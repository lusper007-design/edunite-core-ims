// Local answer engine for the EMIS Assistant.
// Used as the instant/offline fallback when the live AI model is unavailable.
import { emisKnowledgeBase, type EmisKbEntry } from "./emis-knowledge-base";
import {
  capabilityAnswerFor,
  capabilityKbEntries,
  capabilityUpdateSummary,
} from "./emis-capabilities";
import { firstName } from "./chat-names";

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function scoreEntry(entry: EmisKbEntry, q: string): number {
  const nq = normalize(q);
  if (!nq) return 0;
  let score = 0;
  for (const kw of entry.keywords) {
    const nk = normalize(kw);
    if (!nk) continue;
    if (nq.includes(nk)) {
      // Longer keyword matches weigh more; live-generated entries weigh more
      // still so their current application lists win over stored descriptions.
      score += (1 + Math.min(nk.length / 6, 2)) * (entry.priority ?? 1);
    }
  }
  return score;
}

// Curated answers plus entries generated from the live launcher registry, so a
// new or renamed application is answered without editing the knowledge base.
const KNOWLEDGE: EmisKbEntry[] = [...emisKnowledgeBase, ...capabilityKbEntries()];

export type AnswerMatch = { answer: string; score: number };

/**
 * Best knowledge-base entry plus its confidence score, so the widget can answer
 * common questions instantly and only call the AI when the local match is weak.
 */
export function findAnswerMatch(question: string): AnswerMatch | null {
  const nq = normalize(question);
  if (!nq) return null;
  let best: EmisKbEntry | null = null;
  let bestScore = 0;
  for (const entry of KNOWLEDGE) {
    const s = scoreEntry(entry, question);
    if (s > bestScore) {
      bestScore = s;
      best = entry;
    }
  }
  return best && bestScore > 0 ? { answer: best.answer, score: bestScore } : null;
}

/**
 * Adds the user's name and a thank-you to a reply that does not already
 * address or thank them. Used for both knowledge-base and AI answers.
 */
export function personalize(answer: string, name?: string | null): string {
  const who = firstName(name);
  const body = answer.trim();
  if (!who || !body) return body;
  const named = new RegExp(`\\b${who.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(body);
  const thanked = /\bthank(s| you)\b/i.test(body);
  if (named && thanked) return body;
  if (thanked) return `${who}, ${body.charAt(0).toLowerCase()}${body.slice(1)}`;
  return `${body}\n\nThank you, ${who}.`;
}

export function findAnswer(question: string, name?: string | null): string {
  const nq = normalize(question);
  const who = firstName(name);
  if (!nq) {
    return personalize(
      "Could you type your question? For example: “How do I submit a requisition?”",
      who,
    );
  }

  const match = findAnswerMatch(question);
  if (match) return personalize(match.answer, who);

  // Greetings / small talk.
  if (/\b(hi|hello|hey|greetings|good (morning|afternoon|evening))\b/.test(nq)) {
    return who
      ? `Hello ${who}, thank you for stopping by. Ask me anything about the Edunite2Serve system — for example how to submit a requisition, where to find your tasks, or how leave approval works.`
      : "Hello! I'm the EMIS Assistant. Ask me anything about the Edunite2Serve system — for example: how to submit a requisition, where to find your tasks, or how leave approval works.";
  }
  if (/\b(thanks|thank you|thx|appreciate)\b/.test(nq)) {
    return who
      ? `You're very welcome, ${who}. Is there anything else you'd like to know about EMIS?`
      : "You're welcome! Is there anything else you'd like to know about EMIS?";
  }
  if (/\b(bye|goodbye|see you|cya)\b/.test(nq)) {
    return who
      ? `Goodbye ${who}, and thank you for using EMIS. Open the assistant anytime you need quick help.`
      : "Goodbye! Feel free to open the EMIS Assistant anytime you need quick help.";
  }

  // "What does the system do now?" — answered from the live registry, so it
  // always reflects the current build rather than a stored description.
  if (
    /\b(latest|newest|new|updated|updates|changed|changes|current|features|capabilities|modules|what can (the|this) system do|what does (the|this) system do|what is in emis|what's in emis)\b/.test(
      nq,
    )
  ) {
    return personalize(
      `Here is what EMIS currently offers, taken from the running system:\n\n${capabilityUpdateSummary()}\n\nAsk me about any dashboard or application and I'll explain how it works.`,
      who,
    );
  }

  if (/\b(who are you|what are you|your name|what can you do|help)\b/.test(nq)) {
    return personalize(
      "I'm the EMIS Assistant — a built-in guide for the Edunite2Serve Integrated Management System. I can explain how requisitions, tasks, attendance, leave, reports, dashboards and roles work. Try asking “How do I submit a requisition?” or “Where are my tasks?”.",
      who,
    );
  }

  // "Where do I find X?" for an application that exists in this build.
  const capability = capabilityAnswerFor(question);
  if (capability) return personalize(capability, who);

  return personalize(
    "I'm not sure I have a specific answer for that yet, but I can help with EMIS topics like requisitions, finance approvals, tasks, attendance, leave, reports, dashboards, roles and password resets. Could you rephrase, or pick one of the quick questions below?",
    who,
  );
}
