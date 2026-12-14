// Local answer engine for the EMIS Assistant.
// Used as the instant/offline fallback when the live AI model is unavailable.
import { emisKnowledgeBase, type EmisKbEntry } from "./emis-knowledge-base";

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
      // Longer keyword matches weigh more.
      score += 1 + Math.min(nk.length / 6, 2);
    }
  }
  return score;
}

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
  for (const entry of emisKnowledgeBase) {
    const s = scoreEntry(entry, question);
    if (s > bestScore) {
      bestScore = s;
      best = entry;
    }
  }
  return best && bestScore > 0 ? { answer: best.answer, score: bestScore } : null;
}

export function findAnswer(question: string): string {
  const nq = normalize(question);
  if (!nq) {
    return "Could you type your question? For example: “How do I submit a requisition?”";
  }

  const match = findAnswerMatch(question);
  if (match) return match.answer;

  // Greetings / small talk.
  if (/\b(hi|hello|hey|greetings|good (morning|afternoon|evening))\b/.test(nq)) {
    return "Hello! I'm the EMIS Assistant. Ask me anything about the Edunite2Serve system — for example: how to submit a requisition, where to find your tasks, or how leave approval works.";
  }
  if (/\b(thanks|thank you|thx|appreciate)\b/.test(nq)) {
    return "You're welcome! Is there anything else you'd like to know about EMIS?";
  }
  if (/\b(bye|goodbye|see you|cya)\b/.test(nq)) {
    return "Goodbye! Feel free to open the EMIS Assistant anytime you need quick help.";
  }
  if (/\b(who are you|what are you|your name|what can you do|help)\b/.test(nq)) {
    return "I'm the EMIS Assistant — a built-in guide for the Edunite2Serve Integrated Management System. I can explain how requisitions, tasks, attendance, leave, dashboards and roles work. Try asking “How do I submit a requisition?” or “Where are my tasks?”.";
  }

  return "I'm not sure I have a specific answer for that yet, but I can help with EMIS topics like requisitions, finance approvals, tasks, attendance, leave, dashboards, roles and password resets. Could you rephrase, or pick one of the quick questions below?";
}
