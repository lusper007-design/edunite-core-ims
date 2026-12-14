/**
 * Chat transcripts are kept in the visitor's browser so the assistant can be
 * reopened with its earlier conversations. Nothing here is organisational
 * record data: it is the visitor's own chat history only.
 */

import { firstName } from "./chat-names";

export type ChatRole = "user" | "assistant";

export type ChatMessage = {
  id: string;
  role: ChatRole;
  text: string;
  ts: number;
};

export type Conversation = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
};

const STORAGE_KEY = "emis-assistant-conversations-v1";
export const MAX_CONVERSATIONS = 30;
const MAX_MESSAGES_PER_CHAT = 200;

export const WELCOME_MESSAGE_ID = "welcome";

export function newId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${Date.now().toString(36)}-${rand}`;
}

/**
 * Conversations are stored server-side, so a new chat needs a real UUID up
 * front. The browser generates it and the server accepts it as the primary key.
 */
export function newChatId(): string {
  const scope = globalThis.crypto;
  if (scope && typeof scope.randomUUID === "function") return scope.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const value = Math.floor(Math.random() * 16);
    return (c === "x" ? value : (value & 0x3) | 0x8).toString(16);
  });
}

export function welcomeText(name?: string | null): string {
  const who = firstName(name);
  if (!who) {
    return "Hi! I'm EMIS, your Edunite2Serve assistant. Ask me about requisitions, invoices, reports, tasks, attendance, leave, roles or any dashboard — or tap the microphone and speak your question.";
  }
  return `Hello ${who}, I'm EMIS, your Edunite2Serve assistant. Thank you for using the system. Ask me about requisitions, invoices, reports, tasks, attendance, leave, roles or any dashboard — or tap the microphone and speak your question.`;
}

export function createConversation(name?: string | null): Conversation {
  const now = Date.now();
  return {
    id: newChatId(),
    title: "New chat",
    createdAt: now,
    updatedAt: now,
    messages: [{ id: WELCOME_MESSAGE_ID, role: "assistant", text: welcomeText(name), ts: now }],
  };
}

export function titleFromMessage(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "New chat";
  return clean.length > 48 ? `${clean.slice(0, 48)}…` : clean;
}

function isMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== "object") return false;
  const m = value as Record<string, unknown>;
  return (
    typeof m["id"] === "string" &&
    (m["role"] === "user" || m["role"] === "assistant") &&
    typeof m["text"] === "string" &&
    typeof m["ts"] === "number"
  );
}

function isConversation(value: unknown): value is Conversation {
  if (!value || typeof value !== "object") return false;
  const c = value as Record<string, unknown>;
  return (
    typeof c["id"] === "string" &&
    typeof c["title"] === "string" &&
    typeof c["createdAt"] === "number" &&
    typeof c["updatedAt"] === "number" &&
    Array.isArray(c["messages"]) &&
    c["messages"].every(isMessage)
  );
}

export function loadConversations(): Conversation[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const list = parsed.filter(isConversation);
    return list
      .map((c) => ({ ...c, messages: c.messages.slice(-MAX_MESSAGES_PER_CHAT) }))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_CONVERSATIONS);
  } catch {
    return [];
  }
}

export function saveConversations(list: Conversation[]): void {
  if (typeof window === "undefined") return;
  try {
    const trimmed = [...list]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_CONVERSATIONS)
      .map((c) => ({ ...c, messages: c.messages.slice(-MAX_MESSAGES_PER_CHAT) }));
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // A full or blocked storage area must never break the chat itself.
  }
}

export function formatWhen(ts: number): string {
  const date = new Date(ts);
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  if (sameDay) {
    return date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export function messageCountLabel(count: number): string {
  const spoken = Math.max(0, count - 1);
  if (spoken === 0) return "No messages yet";
  return spoken === 1 ? "1 message" : `${spoken} messages`;
}
