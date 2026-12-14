import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { displayNameFromEmail } from "../../display-name";

/**
 * Resolves the signed-in user's display name for the assistant.
 * Order: auth metadata → staff directory record → e-mail local part.
 * Returns "" when nothing is available, so replies stay neutral.
 */
export function useAssistantName(): string {
  const [name, setName] = useState("");

  useEffect(() => {
    let active = true;

    const resolve = async () => {
      try {
        const { data } = await supabase.auth.getUser();
        const user = data.user;
        if (!active || !user) return;

        const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
        const metaName = [meta["full_name"], meta["name"], meta["display_name"]].find(
          (value): value is string => typeof value === "string" && value.trim().length > 0,
        );
        if (metaName) {
          setName(metaName.trim());
          return;
        }

        const { data: binding } = await supabase
          .from("emis_staff_auth_bindings")
          .select("staff_id")
          .eq("auth_user_id", user.id)
          .eq("is_active", true)
          .maybeSingle();
        const staffId = binding?.staff_id;
        if (staffId) {
          const { data: staff } = await supabase
            .from("emis_staff")
            .select("full_name")
            .eq("staff_id", staffId)
            .maybeSingle();
          const full = staff?.full_name?.trim();
          if (full) {
            if (active) setName(full);
            return;
          }
        }

        if (active && user.email) setName(displayNameFromEmail(user.email));
      } catch {
        /* the assistant still works without a name */
      }
    };

    void resolve();
    return () => {
      active = false;
    };
  }, []);

  return name;
}
