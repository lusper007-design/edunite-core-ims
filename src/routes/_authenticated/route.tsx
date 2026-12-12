import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { EmisChatWidget } from "@/lib/components/emis-chat/EmisChatWidget";

/**
 * The Supabase client is created lazily and throws when the Cloud environment
 * variables are not present in the running bundle. That used to surface as a
 * white screen because the throw happened inside `beforeLoad`. We now catch it
 * and send the user to the sign-in route, which renders a readable message.
 */
function isConfigurationError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /Missing Cloud environment variable/i.test(message);
}

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    try {
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) throw redirect({ to: "/auth" });
      return { user: data.user };
    } catch (error) {
      // A redirect is a control-flow signal, not a failure — let it through.
      if (error && typeof error === "object" && "to" in error) throw error;
      if (isConfigurationError(error)) {
        console.error("[auth-gate] Cloud environment variables are missing from this build.");
      }
      throw redirect({ to: "/auth" });
    }
  },
  component: () => (
    <>
      <Outlet />
      <EmisChatWidget />
    </>
  ),
});
