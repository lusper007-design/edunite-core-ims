import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { findAnswer } from "@/lib/components/emis-chat/emis-answer-engine";
import { firstName } from "@/lib/components/emis-chat/chat-names";
import { EMIS_ASSISTANT_SYSTEM_PROMPT } from "@/lib/emis-assistant-guide";

type ChatTurn = { role: "user" | "assistant"; text: string };

const InputSchema = z.object({
  question: z.string().min(1).max(2000),
  userName: z.string().max(120).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        text: z.string().max(4000),
      }),
    )
    .max(12)
    .optional(),
});

/**
 * The assistant speaks to the signed-in user by name and thanks them.
 * The name is display data only — it never grants access to anything.
 */
function systemPromptFor(name?: string | null): string {
  const who = firstName(name);
  if (!who) {
    return `${EMIS_ASSISTANT_SYSTEM_PROMPT}\n\nFinish every reply by thanking the user for using EMIS.`;
  }
  return `${EMIS_ASSISTANT_SYSTEM_PROMPT}\n\nYou are speaking with ${who}. Address them by their first name (${who}) at least once in every reply, and finish by thanking them for using EMIS.`;
}

type Provider = "openai" | "gemini" | "anthropic";

function resolveProvider(): { provider: Provider; key: string } | null {
  const openai = process.env["OPENAI_API_KEY"];
  if (openai) return { provider: "openai", key: openai };
  const gemini = process.env["GEMINI_API_KEY"] ?? process.env["GOOGLE_API_KEY"];
  if (gemini) return { provider: "gemini", key: gemini };
  const anthropic = process.env["ANTHROPIC_API_KEY"];
  if (anthropic) return { provider: "anthropic", key: anthropic };
  return null;
}

async function callOpenAi(
  key: string,
  turns: ChatTurn[],
  question: string,
  system: string,
): Promise<string> {
  const model = process.env["OPENAI_MODEL"] ?? "gpt-4o-mini";
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.3,
      max_tokens: 700,
      messages: [
        { role: "system", content: system },
        ...turns.map((t) => ({ role: t.role, content: t.text })),
        { role: "user", content: question },
      ],
    }),
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const json = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  return json.choices?.[0]?.message?.content ?? "";
}

// Google retires model ids over time, so fall back through the current ones
// instead of failing the whole chat when the configured model is gone.
const GEMINI_FALLBACK_MODELS = ["gemini-3.8-flash", "gemini-2.5-flash", "gemini-2.0-flash"];

// Remember the model that answered last so later questions skip the probing.
let cachedModel: string | null = null;

async function callGemini(
  key: string,
  turns: ChatTurn[],
  question: string,
  system: string,
): Promise<string> {
  const configured = process.env["GEMINI_MODEL"];
  const models = configured
    ? [configured, ...GEMINI_FALLBACK_MODELS.filter((m) => m !== configured)]
    : GEMINI_FALLBACK_MODELS;

  if (cachedModel && !models.includes(cachedModel)) models.unshift(cachedModel);

  let lastError = "";
  for (const model of models) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [
            ...turns.map((t) => ({
              role: t.role === "assistant" ? "model" : "user",
              parts: [{ text: t.text }],
            })),
            { role: "user", parts: [{ text: question }] },
          ],
          generationConfig: { temperature: 0.2, maxOutputTokens: 400 },
        }),
        signal: AbortSignal.timeout(12000),
      },
    );
    if (res.ok) {
      const json = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const parts = json.candidates?.[0]?.content?.parts ?? [];
      const text = parts.map((p) => p.text ?? "").join("");
      if (text.trim()) {
        cachedModel = model;
        return text;
      }
      lastError = `Gemini ${model}: empty response`;
      continue;
    }
    lastError = `Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`;
    // Only a missing/retired model is worth retrying with another id.
    if (res.status !== 404) break;
  }
  throw new Error(lastError || "Gemini request failed");
}

async function callAnthropic(
  key: string,
  turns: ChatTurn[],
  question: string,
  system: string,
): Promise<string> {
  const model = process.env["ANTHROPIC_MODEL"] ?? "claude-3-5-haiku-latest";
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 700,
      temperature: 0.3,
      system,
      messages: [
        ...turns.map((t) => ({ role: t.role, content: t.text })),
        { role: "user", content: question },
      ],
    }),
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`Anthropic ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const json = (await res.json()) as { content?: { text?: string }[] };
  return (json.content ?? []).map((c) => c.text ?? "").join("");
}

/**
 * Live EMIS Assistant endpoint.
 * Answers questions about the system using the configured AI provider.
 * Falls back to the built-in guide when no provider is configured or the
 * provider call fails, so the assistant always replies.
 */
export const askEmisAssistant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => InputSchema.parse(data))
  .handler(async ({ data }) => {
    const question = data.question.trim();
    const userName = firstName(data.userName);
    const system = systemPromptFor(userName);
    const turns = (data.history ?? []).slice(-8);
    const resolved = resolveProvider();

    if (!resolved) {
      return {
        answer: findAnswer(question, userName),
        configured: false,
        source: "guide" as const,
      };
    }

    try {
      const answer =
        resolved.provider === "openai"
          ? await callOpenAi(resolved.key, turns, question, system)
          : resolved.provider === "gemini"
            ? await callGemini(resolved.key, turns, question, system)
            : await callAnthropic(resolved.key, turns, question, system);

      const trimmed = answer.trim();
      if (trimmed) {
        return { answer: trimmed, configured: true, source: "ai" as const };
      }
    } catch (error) {
      console.error(
        "[emis-assistant] provider call failed:",
        error instanceof Error ? error.message : String(error),
      );
    }

    return {
      answer: findAnswer(question, userName),
      configured: true,
      source: "guide" as const,
    };
  });
