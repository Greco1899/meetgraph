// Demo profiles: made-up people mixed into the live graph so it isn't empty at the start of an event.
// They are client-only (never written to Supabase), flagged `demo: true`, drawn as solid grey-purple squares,
// left out of suggestions, and can't be "met". They disappear once DEMO_UNTIL real people have joined.
import type { Connection, Participant } from "./supabase";
import { matchRoles, suggestBuildingTopics } from "./topics";

type Seed = [
  name: string,
  keyboard: Participant["keyboard"],
  agents: string[],
  into: string[],
  role: string,
  workingOn: string,
];

const SEEDS: Seed[] = [
  ["Wei Ling", "must-have", ["Claude Duet", "Hermes Agent"], ["Coffee", "Bouldering", "Photography"], "Designer at a fintech", "a plant sensor for my HDB corridor"],
  ["Arjun", "must-have", ["Claude Duet", "OpenClaw"], ["Bouldering", "Games", "Anime"], "Backend engineer", "an AI agent that files my receipts"],
  ["Mei Xin", "meh", ["OpenAI Dots"], ["Coffee", "Food hunting", "Travel"], "Product manager", "a budgeting app for students"],
  ["Hafiz", "must-have", ["Built my own 🛠️", "Grok Bot"], ["Football", "Games", "Cycling"], "Founder", "robot arm that sorts recycling"],
  ["Priya", "meh", ["Claude Duet", "Meta Muse"], ["Reading", "Running", "Coffee"], "Data scientist at a bank", "dashboards for climate data"],
  ["Jun Hao", "must-have", ["Hermes Agent", "OpenClaw"], ["Board games", "Anime", "Music"], "Frontend developer", "a rhythm game for the browser"],
  ["Siti", "meh", ["Curious but haven't tried"], ["Cooking", "Food hunting", "Pets"], "Community manager", "events for a makers community"],
  ["Daniel", "must-have", ["Claude Duet", "Built my own 🛠️"], ["Cycling", "Photography", "Coffee"], "ML engineer", "an LLM that tags my photos"],
  ["Aisyah", "meh", ["OpenAI Dots", "Meta Muse"], ["Travel", "Reading", "Music"], "UX researcher", "learning app for language students"],
  ["Ken", "must-have", ["Grok Bot"], ["Games", "Board games", "Football"], "Indie game developer", "a co-op games night tracker"],
  ["Rachel", "meh", ["Claude Duet"], ["Running", "Pets", "Cooking"], "Marketing lead", "automating weekly reports"],
  ["Vikram", "must-have", ["OpenClaw", "Hermes Agent"], ["Bouldering", "Coffee", "Cycling"], "CTO at a startup", "agents for customer support"],
  ["Li Ting", "meh", ["Nope, not for me"], ["Photography", "Travel", "Food hunting"], "Freelance illustrator", "a zine about hawker food"],
  ["Marcus", "must-have", ["Claude Duet", "OpenAI Dots"], ["Football", "Running", "Music"], "Software engineer", "a fitness app with sleep tracking"],
  ["Nur", "meh", ["Meta Muse"], ["Anime", "Games", "Reading"], "Student at NUS", "a chatbot for course questions"],
  ["Ethan", "must-have", ["Built my own 🛠️"], ["Cycling", "Board games", "Coffee"], "Hardware engineer", "an esp32 sensor for my bike"],
  ["Farah", "meh", ["Claude Duet", "Hermes Agent"], ["Cooking", "Travel", "Pets"], "Investor", "a newsletter on climate startups"],
  ["Ryan", "must-have", ["Grok Bot", "OpenClaw"], ["Games", "Music", "Bouldering"], "DevRel at a dev tools company", "web extension for code reviews"],
];

export const DEMO_UNTIL = 10;

const MET_PAIRS: [number, number][] = [[0, 1], [0, 7], [1, 11], [3, 9], [5, 17], [2, 12], [4, 16], [8, 14]];

// One per SEEDS row, in order.
const COUNTRIES = [
  "Singapore", "India", "Singapore", "Malaysia", "India", "Singapore", "Indonesia", "Australia", "Malaysia",
  "Singapore", "Philippines", "India", "Singapore", "UK", "Singapore", "Vietnam", "USA", "Singapore",
];

const id = (i: number) => `demo-${i}`;

export const DEMO_PEOPLE: Participant[] = SEEDS.map(([name, keyboard, agents, into, role, workingOn], i) => ({
  id: id(i),
  name,
  role,
  interests: [],
  looking_for: null,
  keyboard,
  agents,
  into_topics: into,
  works_as: matchRoles(role),
  working_on: workingOn,
  working_on_topics: suggestBuildingTopics(workingOn),
  linkedin: null,
  country: COUNTRIES[i] ?? null,
  created_at: new Date(Date.UTC(2026, 11, 10, 11, i)).toISOString(),
  demo: true,
}));

export const DEMO_CONNECTIONS: Connection[] = MET_PAIRS.map(([a, b], i) => ({
  id: `demo-c${i}`,
  source: id(a),
  target: id(b),
  created_at: new Date(Date.UTC(2026, 11, 10, 12, i)).toISOString(),
}));

