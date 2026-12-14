import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { chatWidgetCopy } from "../../chat-widget-copy";
import { chatWidgetStyles } from "./chat-widget-styles";
import {
  ChatIcon,
  CloseIcon,
  HistoryIcon,
  MicIcon,
  PlusIcon,
  SendIcon,
  TrashIcon,
} from "./chat-widget-icons";
import { findAnswer, findAnswerMatch } from "./emis-answer-engine";
import { askEmisAssistant } from "../../emis-assistant.functions";
import {
  type AssistantChat,
  appendAssistantMessages,
  createAssistantChat,
  deleteAssistantChat,
  importAssistantChat,
  listAssistantChats,
} from "../../assistant-chats.functions";
import {
  type ChatMessage,
  type Conversation,
  MAX_CONVERSATIONS,
  WELCOME_MESSAGE_ID,
  createConversation,
  formatWhen,
  loadConversations,
  messageCountLabel,
  newId,
  saveConversations,
  titleFromMessage,
  welcomeText,
} from "./chat-history";

/** A local knowledge-base hit this strong is answered without a round trip. */
const INSTANT_ANSWER_SCORE = 3;

type SpeechResultLike = { isFinal: boolean; 0: { transcript: string } };
type SpeechEventLike = {
  resultIndex: number;
  results: { length: number } & Record<number, SpeechResultLike>;
};
type SpeechErrorLike = { error?: string };

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechEventLike) => void) | null;
  onerror: ((event: SpeechErrorLike) => void) | null;
  onend: (() => void) | null;
};

type Turn = { role: "user" | "assistant"; text: string };

/** Map a stored conversation onto the widget's local shape. */
function toConversation(chat: AssistantChat): Conversation {
  const created = new Date(chat.createdAt).getTime();
  const createdAt = Number.isFinite(created) ? created : Date.now();
  const updated = new Date(chat.updatedAt).getTime();
  const messages: ChatMessage[] = chat.messages.map((m) => ({
    id: m.id,
    role: m.role,
    text: m.body,
    ts: new Date(m.createdAt).getTime() || createdAt,
  }));
  return {
    id: chat.id,
    title: chat.title,
    createdAt,
    updatedAt: Number.isFinite(updated) ? updated : createdAt,
    messages:
      messages.length > 0
        ? messages
        : [{ id: WELCOME_MESSAGE_ID, role: "assistant", text: welcomeText(), ts: createdAt }],
  };
}

export function EmisChatWidget() {
  const askAssistant = useServerFn(askEmisAssistant);
  const [open, setOpen] = useState(false);
  const [showTeaser, setShowTeaser] = useState(true);
  const [view, setView] = useState<"chat" | "history">("chat");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState("");
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const [listening, setListening] = useState(false);
  const [note, setNote] = useState("");
  const loadedRef = useRef(false);
  const threadRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  // Paint the cached conversations immediately, then reconcile with Cloud.
  useEffect(() => {
    const saved = loadConversations();
    const list = saved.length > 0 ? saved : [createConversation()];
    setConversations(list);
    setActiveId(list[0]?.id ?? "");
    loadedRef.current = true;
  }, []);

  useEffect(() => {
    if (!loadedRef.current) return;
    saveConversations(conversations);
  }, [conversations]);

  // Cloud is the source of truth so history survives a new device or browser.
  useEffect(() => {
    let cancelled = false;
    const sync = async () => {
      try {
        const stored = await listAssistantChats();
        if (cancelled) return;
        if (stored.length > 0) {
          const mapped = stored.map(toConversation);
          setConversations(mapped);
          setActiveId((prev) => (mapped.some((c) => c.id === prev) ? prev : (mapped[0]?.id ?? "")));
          return;
        }
        // Nothing stored yet: keep this browser's earlier chats by uploading them.
        const local = loadConversations()
          .map((chat) => ({
            title: chat.title,
            messages: chat.messages
              .filter((m) => m.id !== WELCOME_MESSAGE_ID)
              .slice(-200)
              .map((m) => ({ role: m.role, body: m.text })),
          }))
          .filter((chat) => chat.messages.length > 0)
          .slice(0, 10);
        for (const chat of local) {
          await importAssistantChat({ data: chat });
        }
        if (cancelled || local.length === 0) return;
        const uploaded = await listAssistantChats();
        if (cancelled || uploaded.length === 0) return;
        const mapped = uploaded.map(toConversation);
        setConversations(mapped);
        setActiveId(mapped[0]?.id ?? "");
      } catch {
        // Offline or signed out: the cached conversation stays usable.
      }
    };
    void sync();
    return () => {
      cancelled = true;
    };
  }, []);

  const active = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? conversations[0],
    [conversations, activeId],
  );
  const messages = active?.messages ?? [];
  const hasUserMessage = messages.some((m) => m.role === "user");

  useEffect(() => {
    if (view !== "chat") return;
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, typing, view, open]);

  useEffect(
    () => () => {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    },
    [],
  );

  const appendMessage = (convId: string, message: ChatMessage) => {
    const current = conversations.find((c) => c.id === convId);
    const alreadyTitled = current?.messages.some((m) => m.role === "user") ?? false;
    const nextTitle =
      alreadyTitled || message.role !== "user" ? current?.title : titleFromMessage(message.text);

    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== convId) return c;
        const titled = c.messages.some((m) => m.role === "user");
        return {
          ...c,
          messages: [...c.messages, message],
          title: titled || message.role !== "user" ? c.title : titleFromMessage(message.text),
          updatedAt: Date.now(),
        };
      }),
    );

    // Persist to Cloud so the thread survives refresh, logout and new devices.
    void appendAssistantMessages({
      data: {
        chatId: convId,
        ...(nextTitle ? { title: nextTitle } : {}),
        messages: [{ role: message.role, body: message.text }],
      },
    }).catch(() => {});
  };

  const speak = (value: string) => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(value.slice(0, 600));
      utterance.lang = navigator.language || "en-US";
      utterance.rate = 1.05;
      window.speechSynthesis.speak(utterance);
    } catch {
      /* spoken replies are optional */
    }
  };

  const answer = async (convId: string, question: string, history: Turn[], spoken: boolean) => {
    const local = findAnswerMatch(question);
    if (local && local.score >= INSTANT_ANSWER_SCORE) {
      appendMessage(convId, { id: newId(), role: "assistant", text: local.answer, ts: Date.now() });
      if (spoken) speak(local.answer);
      return;
    }
    setTyping(true);
    try {
      const result = await askAssistant({ data: { question, history } });
      const reply = (result?.answer ?? "").trim() || findAnswer(question);
      appendMessage(convId, { id: newId(), role: "assistant", text: reply, ts: Date.now() });
      if (spoken) speak(reply);
    } catch {
      const fallback = findAnswer(question);
      appendMessage(convId, {
        id: newId(),
        role: "assistant",
        text: fallback || "I couldn't reach the assistant just now. Please try again in a moment.",
        ts: Date.now(),
      });
    } finally {
      setTyping(false);
    }
  };

  const send = (raw: string, spoken = false) => {
    const body = raw.trim();
    const convId = active?.id ?? "";
    if (!body || typing || !convId) return;
    const history: Turn[] = messages
      .filter((m) => m.id !== WELCOME_MESSAGE_ID)
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));
    appendMessage(convId, { id: newId(), role: "user", text: body, ts: Date.now() });
    setText("");
    setNote("");
    void answer(convId, body, history, spoken);
  };

  const stopListening = () => {
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setListening(false);
  };

  const startListening = () => {
    if (listening) {
      stopListening();
      return;
    }
    const scope = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Recognition = scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
    if (!Recognition) {
      setNote("Voice input isn't available in this browser. Please type your question instead.");
      return;
    }
    const recognition = new Recognition();
    recognition.lang = navigator.language || "en-US";
    recognition.interimResults = true;
    recognition.continuous = false;
    let finalText = "";
    recognition.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (!result) continue;
        if (result.isFinal) finalText += result[0].transcript;
        else interim += result[0].transcript;
      }
      setText(finalText || interim);
    };
    recognition.onerror = (event) => {
      recognitionRef.current = null;
      setListening(false);
      setNote(
        event?.error === "not-allowed" || event?.error === "service-not-allowed"
          ? "Microphone access is blocked. Allow it in your browser settings and try again."
          : "I couldn't hear that clearly. Please try again or type your question.",
      );
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setListening(false);
      const said = finalText.trim();
      if (said) send(said, true);
    };
    recognitionRef.current = recognition;
    setNote("");
    setListening(true);
    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setListening(false);
      setNote("Voice input couldn't start. Please type your question.");
    }
  };

  const startNewChat = () => {
    const fresh = createConversation();
    setConversations((prev) => [fresh, ...prev].slice(0, MAX_CONVERSATIONS));
    setActiveId(fresh.id);
    setView("chat");
    setText("");
    setNote("");
    setTyping(false);
    void createAssistantChat({ data: { id: fresh.id, title: fresh.title } }).catch(() => {});
  };

  const openConversation = (id: string) => {
    setActiveId(id);
    setView("chat");
    setNote("");
  };

  const deleteConversation = (id: string) => {
    const next = conversations.filter((c) => c.id !== id);
    void deleteAssistantChat({ data: { id } }).catch(() => {});
    if (next.length === 0) {
      const fresh = createConversation();
      setConversations([fresh]);
      setActiveId(fresh.id);
      void createAssistantChat({ data: { id: fresh.id, title: fresh.title } }).catch(() => {});
      return;
    }
    setConversations(next);
    if (id === active?.id) setActiveId(next[0]?.id ?? "");
  };

  return (
    <div className="emis-chat-root">
      <style>{chatWidgetStyles}</style>
      {open ? (
        <section className="emis-chat-panel" aria-label={chatWidgetCopy.panelTitle}>
          <header className="emis-chat-head">
            <div className="emis-chat-head-text">
              <p className="emis-chat-title">
                {view === "history" ? "Chat history" : chatWidgetCopy.panelTitle}
              </p>
              <p className="emis-chat-sub">
                {view === "history"
                  ? `${conversations.length} saved conversation${conversations.length === 1 ? "" : "s"}`
                  : chatWidgetCopy.panelSubtitle}
              </p>
            </div>
            <div className="emis-chat-head-actions">
              <button
                type="button"
                className="emis-chat-icon-btn"
                onClick={startNewChat}
                aria-label="Start a new chat"
                title="New chat"
              >
                <PlusIcon />
              </button>
              <button
                type="button"
                className="emis-chat-icon-btn"
                onClick={() => setView(view === "history" ? "chat" : "history")}
                aria-label="Chat history"
                title="Chat history"
              >
                <HistoryIcon />
              </button>
              <button
                type="button"
                className="emis-chat-close"
                onClick={() => setOpen(false)}
                aria-label={chatWidgetCopy.closeLabel}
              >
                <CloseIcon />
              </button>
            </div>
          </header>

          {view === "history" ? (
            <div className="emis-chat-history">
              {conversations.map((conversation) => (
                <div
                  key={conversation.id}
                  className="emis-chat-hist-item"
                  data-active={conversation.id === active?.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openConversation(conversation.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      openConversation(conversation.id);
                    }
                  }}
                >
                  <span className="emis-chat-hist-main">
                    <span className="emis-chat-hist-title">{conversation.title}</span>
                    <span className="emis-chat-hist-meta">
                      {formatWhen(conversation.updatedAt)} ·{" "}
                      {messageCountLabel(conversation.messages.length)}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="emis-chat-hist-del"
                    aria-label={`Delete ${conversation.title}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      deleteConversation(conversation.id);
                    }}
                  >
                    <TrashIcon />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <>
              <div className="emis-chat-thread" ref={threadRef}>
                {messages.map((message) => (
                  <div key={message.id} className="emis-chat-msg" data-role={message.role}>
                    <div className="emis-chat-bubble">{message.text}</div>
                  </div>
                ))}
                {typing && (
                  <div className="emis-chat-msg" data-role="assistant">
                    <div className="emis-chat-bubble emis-chat-typing">
                      <span />
                      <span />
                      <span />
                    </div>
                  </div>
                )}
              </div>

              {!hasUserMessage && (
                <div className="emis-chat-quick">
                  {chatWidgetCopy.quickReplies.map((question) => (
                    <button
                      key={question}
                      type="button"
                      className="emis-chat-quick-btn"
                      onClick={() => send(question)}
                    >
                      {question}
                    </button>
                  ))}
                </div>
              )}

              {note && <p className="emis-chat-note">{note}</p>}

              <form
                className="emis-chat-composer"
                onSubmit={(event) => {
                  event.preventDefault();
                  send(text);
                }}
              >
                <button
                  type="button"
                  className="emis-chat-mic"
                  data-on={listening}
                  onClick={startListening}
                  aria-label={listening ? "Stop voice input" : "Ask by voice"}
                  title={listening ? "Listening… tap to stop" : "Ask by voice"}
                >
                  <MicIcon />
                </button>
                <textarea
                  className="emis-chat-input"
                  rows={1}
                  value={text}
                  placeholder={
                    listening ? "Listening… speak your question" : chatWidgetCopy.placeholder
                  }
                  onChange={(event) => setText(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      send(text);
                    }
                  }}
                />
                <button
                  type="submit"
                  className="emis-chat-send"
                  aria-label={chatWidgetCopy.sendLabel}
                  disabled={!text.trim() || typing}
                >
                  <SendIcon />
                </button>
              </form>
              <p className="emis-chat-disclaimer">{chatWidgetCopy.disclaimer}</p>
            </>
          )}
        </section>
      ) : (
        <>
          {showTeaser && (
            <button
              type="button"
              className="emis-chat-teaser"
              onClick={() => {
                setOpen(true);
                setShowTeaser(false);
              }}
            >
              {chatWidgetCopy.teaser}
            </button>
          )}
          <button
            type="button"
            className="emis-chat-launcher"
            aria-label={chatWidgetCopy.launcherLabel}
            onClick={() => {
              setOpen(true);
              setShowTeaser(false);
            }}
          >
            <ChatIcon />
          </button>
        </>
      )}
    </div>
  );
}
