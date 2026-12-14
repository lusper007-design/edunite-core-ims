/**
 * Shared name helpers for the EMIS Assistant.
 * Kept free of browser APIs so both the widget and the server function can use it.
 */

/** First name used when the assistant addresses the signed-in user. */
export function firstName(name?: string | null): string {
  const clean = (name ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const first = clean.split(" ")[0] ?? "";
  // Ignore e-mail style fragments such as "user.name" or "user+tag".
  if (!first || /[@.+]/.test(first)) return "";
  return first;
}

/** "Thank you, Sharon." — appended once when a reply does not already thank the user. */
export function thankYou(name?: string | null): string {
  const who = firstName(name);
  return who ? `Thank you, ${who}.` : "Thank you.";
}
