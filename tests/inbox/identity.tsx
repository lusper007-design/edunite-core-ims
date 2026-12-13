import { useEffect } from "react";
import { useIMS } from "@/lib/ims-context";
import { GUEST_USER } from "@/lib/current-user";
import { person } from "./services";
import { identities } from "./identities.mjs";
import { defaultTabForRole } from "@/lib/components/AuthSync";
export { defaultTabForRole };
export function AuthSync({ onResolved }) {
  const { setSessionUser } = useIMS();
  useEffect(() => {
    const [role, title] = identities[person];
    setSessionUser({
      ...GUEST_USER,
      id: person,
      employeeId: person,
      role,
      name: person,
      email: person + "@example.invalid",
      jobTitle: title,
      ...(title === "Finance Lead" ? { financeDesignation: "lead" as const } : {}),
    });
    onResolved(defaultTabForRole(role), role);
  }, []);
  return null;
}
