// The join questions. Every event starts on STARTER_QUESTIONS (events.questions is null) and picks up
// improvements to it automatically. The first time an organiser saves an edit, the event gets its own copy.
// Answers are stored per question id, so rewording a question or its label keeps what people already said.

export type QuestionType = "text" | "one" | "many" | "link";

export type Question = {
  /** Stable key for answers. Never reused for a different meaning within an event. */
  id: string;
  type: QuestionType;
  /** What the form asks. */
  prompt: string;
  hint?: string;
  /** Short name for the answer on profiles, topic nodes and the legend: "From", "Into". */
  label: string;
  /** one / many: the choices offered. */
  options?: string[];
  /** many: how many can be picked. */
  max?: number;
  /** one / many: let people type their own answer. */
  other?: boolean;
  /** Turn answers into topic nodes that link people on the graph. */
  topic?: boolean;
  /** text: suggest topics from the words typed (job roles, project themes). Needs topic. */
  tagger?: "roles" | "projects";
};

/** One answer. text: text and link questions. picks: one / many. tags: topics derived from text, after review. */
export type Answer = { text?: string; picks?: string[]; tags?: string[] };
export type Answers = Record<string, Answer>;

export const LIMITS = { questions: 12, options: 30, max: 10, prompt: 120, hint: 140, label: 24, option: 40, text: 80 } as const;

export const TYPE_NAME: Record<QuestionType, string> = {
  text: "Short answer",
  one: "Pick one",
  many: "Pick several",
  link: "Link",
};

export const STARTER_QUESTIONS: Question[] = [
  {
    id: "role",
    type: "text",
    prompt: "What do you do?",
    hint: "Your role, in a few words.",
    label: "Works as",
    topic: true,
    tagger: "roles",
  },
  {
    id: "from",
    type: "one",
    prompt: "Where are you from?",
    label: "From",
    options: ["Singapore", "Malaysia", "Indonesia", "India", "China", "Philippines", "Vietnam", "Thailand", "Australia", "USA", "UK"],
    other: true,
    topic: true,
  },
  {
    id: "into",
    type: "many",
    prompt: "Pick up to 3 things you're into.",
    label: "Into",
    options: ["Tech", "Startups", "Design", "Coffee", "Food hunting", "Music", "Games", "Photography", "Running", "Cycling", "Reading", "Travel", "Cooking", "Football", "Board games", "Pets"],
    max: 3,
    other: true,
    topic: true,
  },
  {
    id: "working_on",
    type: "text",
    prompt: "What are you working on right now?",
    hint: "A project, a goal, a side quest.",
    label: "Working on",
    topic: true,
    tagger: "projects",
  },
  {
    id: "here_for",
    type: "many",
    prompt: "What are you hoping to get out of today?",
    label: "Here to",
    options: ["Make friends", "Find collaborators", "Learn something", "Hire", "Find a job", "Find customers", "Meet investors", "Give back"],
    max: 2,
    topic: true,
  },
  {
    id: "linkedin",
    type: "link",
    prompt: "LinkedIn or website",
    hint: "So people you missed can find you after the event. Only shown when someone opens your profile.",
    label: "Profile",
  },
];

/** Ready-made extras an organiser can add with one tap. */
export const QUESTION_LIBRARY: Question[] = [
  {
    id: "help_with",
    type: "many",
    prompt: "What could you help others with?",
    label: "Can help with",
    options: ["Design", "Engineering", "Product", "Marketing", "Sales", "Fundraising", "Hiring", "Legal", "Data", "Mentoring"],
    max: 3,
    other: true,
    topic: true,
  },
  {
    id: "looking_for",
    type: "many",
    prompt: "What are you looking for help with?",
    label: "Looking for",
    options: ["Design", "Engineering", "Product", "Marketing", "Sales", "Fundraising", "Hiring", "Legal", "Data", "Mentoring"],
    max: 3,
    other: true,
    topic: true,
  },
  {
    id: "org_type",
    type: "one",
    prompt: "Where do you work?",
    label: "Works at a",
    options: ["Startup", "Big company", "Agency", "Government", "Non-profit", "University", "Freelance", "Between things"],
    topic: true,
  },
  {
    id: "experience",
    type: "one",
    prompt: "How long have you been doing what you do?",
    label: "Experience",
    options: ["Just starting", "1–3 years", "4–9 years", "10+ years"],
    topic: true,
  },
  {
    id: "languages",
    type: "many",
    prompt: "Which languages do you speak?",
    label: "Speaks",
    options: ["English", "Mandarin", "Malay", "Tamil", "Hindi", "Bahasa Indonesia", "Vietnamese", "Thai", "Japanese", "Korean", "Spanish", "French"],
    max: 4,
    other: true,
    topic: true,
  },
  {
    id: "ask_me",
    type: "text",
    prompt: "Ask me about…",
    hint: "A conversation starter: a hobby, a trip, a hot take.",
    label: "Ask me about",
  },
];

/** Templates for a blank question of each type. */
export function blankQuestion(type: QuestionType): Question {
  const id = `q_${Math.random().toString(36).slice(2, 8)}`;
  switch (type) {
    case "text":
      return { id, type, prompt: "", label: "" };
    case "one":
      return { id, type, prompt: "", label: "", options: [], other: false, topic: true };
    case "many":
      return { id, type, prompt: "", label: "", options: [], max: 3, other: false, topic: true };
    case "link":
      return { id, type, prompt: "", label: "Link" };
  }
}

export const questionsOf = (event: { questions?: Question[] | null }) => event.questions ?? STARTER_QUESTIONS;

/** What's wrong with a question list, in words an organiser can act on; null when it can be saved. */
export function problemWith(questions: Question[]): string | null {
  if (questions.length > LIMITS.questions) return `Keep it to ${LIMITS.questions} questions or fewer.`;
  const ids = new Set<string>();
  for (const [i, q] of questions.entries()) {
    const n = `Question ${i + 2}`; // the name is always question 1
    if (ids.has(q.id)) return `${n} is a duplicate.`;
    ids.add(q.id);
    if (!q.prompt.trim()) return `${n} needs a question.`;
    if (!q.label.trim()) return `${n} needs a short label.`;
    if (q.type === "one" || q.type === "many") {
      const opts = (q.options ?? []).map((o) => o.trim()).filter(Boolean);
      if (!opts.length && !q.other) return `${n} needs at least one choice, or let people type their own.`;
      if (opts.length > LIMITS.options) return `${n} has more than ${LIMITS.options} choices.`;
      if (new Set(opts.map(norm)).size !== opts.length) return `${n} lists a choice twice.`;
    }
  }
  return null;
}

/** Trim and cap every field, and drop settings that don't apply to the type, before saving. */
export function cleanQuestions(questions: Question[]): Question[] {
  return questions.map((q) => {
    const base: Question = {
      id: q.id,
      type: q.type,
      prompt: q.prompt.trim().slice(0, LIMITS.prompt),
      label: q.label.trim().slice(0, LIMITS.label),
    };
    if (q.hint?.trim()) base.hint = q.hint.trim().slice(0, LIMITS.hint);
    if (q.type === "one" || q.type === "many") {
      base.options = (q.options ?? []).map((o) => o.trim().slice(0, LIMITS.option)).filter(Boolean);
      base.other = !!q.other;
      base.topic = !!q.topic;
      if (q.type === "many") base.max = Math.min(LIMITS.max, Math.max(1, Math.round(q.max ?? 3)));
    }
    if (q.type === "text" && q.topic && q.tagger) {
      base.topic = true;
      base.tagger = q.tagger;
    }
    return base;
  });
}

export const norm = (s: string) => s.trim().toLowerCase();

/** People who joined before custom questions stored their answers in columns; read those as starter answers. */
export type LegacyColumns = {
  role?: string | null;
  works_as?: string[] | null;
  country?: string | null;
  into_topics?: string[] | null;
  interests?: string[] | null;
  working_on?: string | null;
  working_on_topics?: string[] | null;
  linkedin?: string | null;
};

export function answersOf(p: { answers?: Answers | null } & LegacyColumns): Answers {
  if (p.answers && Object.keys(p.answers).length) return p.answers;
  const a: Answers = {};
  if (p.role) a.role = { text: p.role, tags: p.works_as ?? [] };
  if (p.country) a.from = { picks: [p.country] };
  const into = [...(p.into_topics ?? []), ...(p.interests ?? [])];
  if (into.length) a.into = { picks: into };
  if (p.working_on) a.working_on = { text: p.working_on, tags: p.working_on_topics ?? [] };
  if (p.linkedin) a.linkedin = { text: p.linkedin };
  return a;
}

/** A link people can safely open: https only, LinkedIn tidied. "invalid" when it isn't a web address. */
export function normalizeLink(raw: string): string | null | "invalid" {
  const v = raw.trim();
  if (!v) return null;
  const li = v.match(/^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/([^/?#\s]+)\/?(?:[?#].*)?$/i);
  if (li) return `https://www.linkedin.com/in/${li[1]}`;
  const url = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname.includes(".") && !/\s/.test(v) ? u.toString() : "invalid";
  } catch {
    return "invalid";
  }
}

/** Only https links are ever rendered, whatever was stored. */
export const safeHref = (url: string | undefined) => (url && /^https:\/\/[^\s]+$/i.test(url) ? url : null);
