/** Retry a stale hashed asset once after deployment, without clearing the session. */
export function shouldReloadModule(
  error: unknown,
  storage: Pick<Storage, "getItem" | "setItem">,
  now: number,
): boolean {
  if (
    !(error instanceof Error) ||
    !/Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i.test(
      error.message,
    )
  )
    return false;
  const key = "emis-last-module-reload";
  try {
    const previous = storage.getItem(key);
    if (previous && now - Number(previous) < 60000) return false;
    storage.setItem(key, String(now));
    return true;
  } catch {
    return false;
  }
}
