import { createFileRoute } from "@tanstack/react-router";

/** Temporary diagnostic: verifies the configured key can generate content. */
export const Route = createFileRoute("/api/gemini-models")({
  server: {
    handlers: {
      GET: async () => {
        const key = process.env["GEMINI_API_KEY"] ?? "";
        if (!key) {
          return new Response(JSON.stringify({ ok: false, reason: "no key" }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        const model = "gemini-3.8-flash";
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: "POST",
            headers: { "content-type": "application/json", "x-goog-api-key": key },
            body: JSON.stringify({
              contents: [{ role: "user", parts: [{ text: "Reply with the single word: ready" }] }],
              generationConfig: { maxOutputTokens: 20, temperature: 0 },
            }),
          },
        );
        const body = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          error?: { message?: string };
        };
        const text = (body.candidates?.[0]?.content?.parts ?? [])
          .map((p) => p.text ?? "")
          .join("")
          .trim();
        return new Response(
          JSON.stringify({
            ok: res.ok,
            status: res.status,
            model,
            text,
            error: body.error?.message,
          }),
          {
            status: 200,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          },
        );
      },
    },
  },
});
