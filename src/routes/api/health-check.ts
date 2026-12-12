import { createFileRoute } from "@tanstack/react-router";

/**
 * Public liveness only. Never reveal database errors, auth administrator
 * responses, storage names, email configuration or provider details.
 * Detailed readiness diagnostics belong behind authenticated admin access.
 */
export const Route = createFileRoute("/api/health-check")({
  server: {
    handlers: {
      GET: async () =>
        new Response(JSON.stringify({ ok: true, service: "emis" }), {
          status: 200,
          headers: {
            "content-type": "application/json",
            "cache-control": "no-store",
          },
        }),
    },
  },
});
