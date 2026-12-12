import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { chatWidgetCopy } from "../../chat-widget-copy";
import { chatWidgetStyles } from "./chat-widget-styles";
import { ChatIcon, SendIcon } from "./chat-widget-icons";
import { findAnswer } from "./emis-answer-engine";
import { askEmisAssistant } from "../../emis-assistant.functions";

type Role = "user" | "assistant";

type ChatMessage = {
  id: string;
  role: Role;
  text: string;
  ts: number;
};

const WELCOME: ChatMessage = {
  id: "welcome",
  role: "assistant",
  text: "Hi! I'm the EMIS Assistant. Ask me anything about how this system works — requisitions, tasks, attendance, leave, reports, roles or dashboards.",
  ts: Date.now(),
};

const MAX_HISTORY_TURNS = 8;

export function EmisChatWidget() {
  const [open, setOpen] = useState(false);
  const [showTeaser, setShowTeaser] = useState(true);
  const [text, setText] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME]);
  const [typing, setTyping] = useState(false);

  const threadRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const idRef = useRef(1);
  const askAssistant = useServerFn(askEmisAssistant);

  // Scroll to bottom on new messages / typing.
  useEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, typing, open]);

  // Focus the input when the panel opens.
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => inputRef.current?.focus(), 80);
    return () => clearTimeout(t);
  }, [open]);

  // Hide the teaser after a little while so it doesn't linger.
  useEffect(() => {
    if (!showTeaser) return;
    const t = setTimeout(() => setShowTeaser(false), 12000);
    return () => clearTimeout(t);
  }, [showTeaser]);

  const pushMessage = (role: Role, body: string) => {
    setMessages((prev) => [
      ...prev,
      { id: `m${idRef.current++}`, role, text: body, ts: Date.now() },
    ]);
  };

  /**
   * Ask the live assistant endpoint. The endpoint answers from the configured
   * AI provider and falls back to the built-in EMIS guide, so the user always
   * gets a reply. If the request itself fails (offline, session expired), we
   * answer locally instead of leaving the conversation hanging.
   */
  const respond = async (question: string, history: { role: Role; text: string }[]) => {
    setTyping(true);
    try {
      const result = await askAssistant({ data: { question, history } });
      const answer = result?.answer?.trim();
      pushMessage("assistant", answer && answer.length > 0 ? answer : findAnswer(question));
    } catch (error) {
      console.error("[emis-chat] assistant request failed:", error);
      pushMessage("assistant", findAnswer(question));
    } finally {
      setTyping(false);
    }
  };

  const sendMessage = (content: string) => {
    const body = content.trim();
    if (!body || typing) return;

    const history = messages
      .filter((m) => m.id !== "welcome")
      .slice(-MAX_HISTORY_TURNS)
      .map((m) => ({ role: m.role, text: m.text }));

    pushMessage("user", body);
    setText("");
    void respond(body, history);
  };

  return (
    <>
      {!open && (
        <div className="emis-chat-launcher-wrap">
          {showTeaser && (
            <div
              className="emis-chat-teaser"
              onClick={() => {
                setShowTeaser(false);
                setOpen(true);
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  setShowTeaser(false);
                  setOpen(true);
                }
              }}
            >
              <span>{chatWidgetCopy.teaser}</span>
              <button
                className="emis-chat-teaser-x"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowTeaser(false);
                }}
                aria-label="Dismiss"
              >
                ×
              </button>
            </div>
          )}
          <button
            className="emis-chat-launcher"
            onClick={() => {
              setShowTeaser(false);
              setOpen(true);
            }}
            aria-label="Open EMIS chat"
          >
            <ChatIcon />
          </button>
        </div>
      )}

      {open && (
        <div className="emis-chat-panel">
          <div className="emis-chat-header">
            <div className="emis-chat-header-info">
              <div className="emis-chat-avatar">
                <ChatIcon />
              </div>
              <div>
                <div className="emis-chat-title">{chatWidgetCopy.heading}</div>
                <div className="emis-chat-sub">
                  {typing ? "Typing…" : chatWidgetCopy.subHeading}
                </div>
              </div>
            </div>
            <button
              className="emis-chat-close"
              onClick={() => setOpen(false)}
              aria-label="Close chat"
            >
              ×
            </button>
          </div>

          <div className="emis-chat-body">
            <div className="emis-chat-thread" ref={threadRef} aria-live="polite">
              {messages.map((m) => (
                <div key={m.id} className={`emis-chat-msg ${m.role === "user" ? "out" : "in"}`}>
                  <div className="emis-chat-bubble">
                    <p className="emis-chat-bubble-text" style={{ whiteSpace: "pre-wrap" }}>
                      {m.text}
                    </p>
                  </div>
                </div>
              ))}
              {typing && (
                <div className="emis-chat-typing">
                  <span /> <span /> <span />
                </div>
              )}
            </div>

            {!typing && messages.length <= 1 && (
              <div className="emis-chat-quick">
                {chatWidgetCopy.quickReplies.map((q) => (
                  <button key={q} className="emis-chat-quick-chip" onClick={() => sendMessage(q)}>
                    {q}
                  </button>
                ))}
              </div>
            )}

            <div className="emis-chat-composer">
              <div className="emis-chat-composer-row">
                <textarea
                  ref={inputRef}
                  className="emis-chat-input"
                  rows={1}
                  value={text}
                  placeholder="Type a message…"
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage(text);
                    }
                  }}
                />
                <button
                  className="emis-chat-send"
                  disabled={!text.trim() || typing}
                  onClick={() => sendMessage(text)}
                  aria-label="Send"
                >
                  <SendIcon />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <style>{chatWidgetStyles}</style>
    </>
  );
}
