/** Assignment rows belong to the recipient. The database records the signed-in creator. */
export function taskRecipient(
  person?: { staff_id: string; department_code?: string | null } | null,
) {
  if (!person?.department_code)
    throw new Error("Choose a staff member with an assigned department.");
  return {
    staff_id: person.staff_id,
    assigned_to_staff_id: person.staff_id,
    department_code: person.department_code,
  };
}

export function taskError(error: unknown) {
  const code = error && typeof error === "object" && "code" in error ? error.code : "";
  const message =
    error && typeof error === "object" && "message" in error ? String(error.message) : "";
  if (message.includes("non-executive assignee")) return message;
  if (
    code === "42501" ||
    code === "PGRST116" ||
    /row.level security|permission denied/i.test(message)
  )
    return "Task not saved. Refresh the board and check your access. Ask Super Admin to verify your active role and the recipient’s department if this continues.";
  if (code === "PGRST301" || code === "PGRST303")
    return "Your session expired. Sign in again to save this task.";
  if (error instanceof Error && message.startsWith("Choose a staff member")) return message;
  return "Could not save this task. Check your connection and refresh the board before retrying.";
}
