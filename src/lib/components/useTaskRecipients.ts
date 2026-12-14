import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

// Only filter assignment menus. The director remains reachable for reports and messages.
export function useTaskRecipients() {
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  useEffect(() => {
    let active = true;
    void supabase.rpc("emis_executive_task_exclusions").then(({ data }) => {
      if (active && Array.isArray(data)) setExcluded(new Set(data));
    });
    return () => {
      active = false;
    };
  }, []);
  return (person: { staff_id: string; position?: string | null }) =>
    !excluded.has(person.staff_id) &&
    !/^(executive director|executive lead|ceo|chief executive officer)$/i.test(
      person.position?.trim() ?? "",
    );
}
