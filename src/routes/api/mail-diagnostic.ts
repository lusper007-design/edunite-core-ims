import { createFileRoute } from "@tanstack/react-router";

/**
 * Disabled legacy diagnostic endpoint.
 *
 * This route previously sent unsolicited emails and returned privileged
 * authentication recovery and invitation links without authentication.
 * Keep the existing route path inert to avoid accidental reactivation.
 */
export const Route = createFileRoute("/api/mail-diagnostic")({
  server: {
    handlers: {
      GET: async () =>
        new Response(null, {
          status: 404,
          headers: { "Cache-Control": "no-store" },
        }),
    },
  },
});
