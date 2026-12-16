// Demo profiles: made-up people mixed into the live graph so it isn't empty at the start of an event.
// They are client-only (never written to Supabase), flagged `demo: true`, left out of suggestions,
// and can't be "met". They answer whatever questions the event has, and disappear once DEMO_UNTIL real people join.
import type { Answers, Question } from "./questions";
import type { Connection, Participant } from "./supabase";
import { suggestTags } from "./topics";

// Name, what they do, what they're working on: used for text questions that suggest topics.
const SEEDS: [name: string, role: string, workingOn: string][] = [
  ["Wei Ling", "Designer at a fintech", "a plant sensor for my balcony"],
  ["Arjun", "Backend engineer", "an AI agent that files my receipts"],
  ["Mei Xin", "Product manager", "a budgeting app for students"],
  ["Hafiz", "Founder", "a robot arm that sorts recycling"],
  ["Priya", "Data scientist at a bank", "dashboards for climate data"],
  ["Jun Hao", "Frontend developer", "a rhythm game for the browser"],
  ["Siti", "Community manager", "events for a makers community"],
  ["Daniel", "ML engineer", "an app that tags my photos"],
  ["Aisyah", "UX researcher", "a learning app for language students"],
  ["Ken", "Indie game developer", "a co-op games night tracker"],
  ["Rachel", "Marketing lead", "automating weekly reports"],
  ["Vikram", "CTO at a startup", "agents for customer support"],
  ["Li Ting", "Freelance illustrator", "a zine about hawker food"],
  ["Marcus", "Teacher", "a fitness app with sleep tracking"],
];

export const DEMO_UNTIL = 10;

const MET_PAIRS: [number, number][] = [[0, 1], [0, 7], [1, 11], [3, 9], [5, 13], [2, 12], [4, 10], [8, 6]];

const id = (i: number) => `demo-${i}`;

// Deterministic picks, skewed towards the first few options so demo people overlap the way real rooms do.
function pickFrom(options: string[], person: number, question: number, count: number) {
  const out: string[] = [];
  for (let k = 0; out.length < Math.min(count, options.length) && k < 20; k++) {
    const r = ((person * 7 + question * 5 + k * 3) * 2654435761) % 1000;
    const o = options[Math.floor(((r / 1000) ** 1.6) * options.length)];
    if (!out.includes(o)) out.push(o);
  }
  return out;
}

function demoAnswers(questions: Question[], i: number): Answers {
  const [, role, workingOn] = SEEDS[i];
  const a: Answers = {};
  questions.forEach((q, qi) => {
    if (q.type === "text" && q.tagger) {
      const text = q.tagger === "roles" ? role : workingOn;
      a[q.id] = { text, tags: suggestTags(q.tagger, text) };
    } else if ((q.type === "one" || q.type === "many") && q.options?.length) {
      a[q.id] = { picks: pickFrom(q.options, i, qi, q.type === "one" ? 1 : Math.min(q.max ?? 2, 2 + (i % 2))) };
    }
  });
  return a;
}

export function demoPeople(questions: Question[]): Participant[] {
  return SEEDS.map(([name], i) => ({
    id: id(i),
    name,
    answers: demoAnswers(questions, i),
    created_at: new Date(Date.UTC(2026, 0, 1, 11, i)).toISOString(),
    demo: true,
  }));
}

export const DEMO_CONNECTIONS: Connection[] = MET_PAIRS.map(([a, b], i) => ({
  id: `demo-c${i}`,
  source: id(a),
  target: id(b),
  created_at: new Date(Date.UTC(2026, 0, 1, 12, i)).toISOString(),
}));
