import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type AssistantMessage = {
  id: string;
  role: "user" | "assistant";
  body: string;
  createdAt: string;
};

export type AssistantChat = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: AssistantMessage[];
};

const MAX_CHATS = 30;
const MAX_STORED_MESSAGES = 2000;

const ChatIdSchema = z.object({ id: z.string().uuid() });

const CreateSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1).max(160),
});

const AppendSchema = z.object({
  chatId: z.string().uuid(),
  title: z.string().min(1).max(160).optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        body: z.string().min(1).max(8000),
      }),
    )
    .min(1)
    .max(4),
});

const ImportSchema = z.object({
  title: z.string().min(1).max(160),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        body: z.string().min(1).max(8000),
      }),
    )
    .min(1)
    .max(200),
});

/** Every conversation the signed-in staff member owns, newest first. */
export const listAssistantChats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: chats, error } = await context.supabase
      .from("emis_assistant_chats")
      .select("id,title,created_at,updated_at")
      .order("updated_at", { ascending: false })
      .limit(MAX_CHATS);
    if (error) throw new Error(error.message);

    const rows = chats ?? [];
    if (rows.length === 0) return [] as AssistantChat[];

    const { data: stored, error: messageError } = await context.supabase
      .from("emis_assistant_messages")
      .select("id,chat_id,role,body,created_at")
      .in(
        "chat_id",
        rows.map((chat) => chat.id),
      )
      .order("created_at", { ascending: true })
      .limit(MAX_STORED_MESSAGES);
    if (messageError) throw new Error(messageError.message);

    const byChat = new Map<string, AssistantMessage[]>();
    for (const message of stored ?? []) {
      const list = byChat.get(message.chat_id) ?? [];
      list.push({
        id: message.id,
        role: message.role === "user" ? "user" : "assistant",
        body: message.body,
        createdAt: message.created_at,
      });
      byChat.set(message.chat_id, list);
    }

    return rows.map((chat): AssistantChat => ({
      id: chat.id,
      title: chat.title,
      createdAt: chat.created_at,
      updatedAt: chat.updated_at,
      messages: byChat.get(chat.id) ?? [],
    }));
  });

/** Open a conversation so later messages have somewhere to land. */
export const createAssistantChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => CreateSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("emis_assistant_chats")
      .insert({ id: data.id, title: data.title });
    if (error && error.code !== "23505") throw new Error(error.message);
    return { id: data.id };
  });

/** Append turns to a conversation, creating it if the first write is late. */
export const appendAssistantMessages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => AppendSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { error: chatError } = await context.supabase
      .from("emis_assistant_chats")
      .insert({ id: data.chatId, title: data.title ?? "New chat" });
    if (chatError && chatError.code !== "23505") throw new Error(chatError.message);

    const { error: messageError } = await context.supabase.from("emis_assistant_messages").insert(
      data.messages.map((message) => ({
        chat_id: data.chatId,
        role: message.role,
        body: message.body,
      })),
    );
    if (messageError) throw new Error(messageError.message);

    const patch: { updated_at: string; title?: string } = {
      updated_at: new Date().toISOString(),
    };
    if (data.title) patch.title = data.title;
    const { error: touchError } = await context.supabase
      .from("emis_assistant_chats")
      .update(patch)
      .eq("id", data.chatId);
    if (touchError) throw new Error(touchError.message);

    return { ok: true };
  });

/** Copy a browser-cached conversation into Cloud, preserving its order. */
export const importAssistantChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => ImportSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { data: chat, error } = await context.supabase
      .from("emis_assistant_chats")
      .insert({ title: data.title })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    const base = Date.now();
    const { error: messageError } = await context.supabase.from("emis_assistant_messages").insert(
      data.messages.map((message, index) => ({
        chat_id: chat.id,
        role: message.role,
        body: message.body,
        created_at: new Date(base + index).toISOString(),
      })),
    );
    if (messageError) throw new Error(messageError.message);

    return { id: chat.id };
  });

/** Remove one conversation and its messages (cascade). */
export const deleteAssistantChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => ChatIdSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("emis_assistant_chats")
      .delete()
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
