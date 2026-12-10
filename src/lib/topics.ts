import type { Participant } from "./supabase";

export type TopicKind = "from" | "uses" | "into" | "works" | "building";
export type Topic = { kind: TopicKind; label: string; key: string };

export const KIND_LABEL: Record<TopicKind, string> = {
  from: "From",
  uses: "Uses",
  into: "Into",
  works: "Works as",
  building: "Working on",
};

export const AGENTS = [
  "OpenAI Dots",
  "Claude Duet",
  "Meta Muse",
  "Grok Bot",
  "Hermes Agent",
  "OpenClaw",
  "Built my own 🛠️",
];
export const AGENTS_NOT_YET = ["Curious but haven't tried", "Nope, not for me"];

export const INTO_OPTIONS = [
  "Coffee", "Bouldering", "Food hunting", "Music", "Games", "Photography", "Running", "Cycling",
  "Reading", "Travel", "Cooking", "Football", "Anime", "Board games", "Pets",
];
// Quick picks for "Which country are you from?" (Singapore event); anything else is typed in.
export const COUNTRY_OPTIONS: [flag: string, name: string][] = [
  ["🇸🇬", "Singapore"], ["🇲🇾", "Malaysia"], ["🇮🇩", "Indonesia"], ["🇮🇳", "India"], ["🇨🇳", "China"],
  ["🇵🇭", "Philippines"], ["🇻🇳", "Vietnam"], ["🇹🇭", "Thailand"], ["🇦🇺", "Australia"], ["🇺🇸", "USA"], ["🇬🇧", "UK"],
];
export const MAX_COUNTRY_CHARS = 40;
export const MAX_INTO = 3;
export const MAX_ROLE_WORDS = 5;
export const MAX_BUILDING_CHARS = 60;

export const norm = (s: string) => s.trim().toLowerCase();
export const topicKey = (kind: TopicKind, label: string) => `${kind}:${norm(label)}`;

// Role words → canonical "Works as" label.
const ROLE_ONTOLOGY: [RegExp, string][] = [
  [/\b(designer|design|ux|ui|illustrator|artist)\b/, "Designer"],
  [/\b(engineer|engineering|developer|dev|swe|programmer|coder|software|frontend|backend|fullstack|full-stack)\b/, "Engineer"],
  [/\b(founder|co-?founder|ceo|cto|entrepreneur)\b/, "Founder"],
  [/\b(pm|product|pmm)\b/, "Product"],
  [/\b(data|analyst|analytics|scientist)\b/, "Data"],
  [/\b(ml|ai|machine learning)\b/, "AI / ML"],
  [/\b(student|undergrad|phd|intern)\b/, "Student"],
  [/\b(research|researcher)\b/, "Researcher"],
  [/\b(marketing|marketer|growth|brand|community)\b/, "Marketing"],
  [/\b(sales|bd|business development|account)\b/, "Sales"],
  [/\b(investor|vc|angel|partner)\b/, "Investor"],
  [/\b(consultant|consulting|advisor)\b/, "Consultant"],
  [/\b(teacher|lecturer|professor|educator|tutor|trainer)\b/, "Educator"],
  [/\b(writer|content|journalist|editor|creator)\b/, "Creator"],
  [/\b(ops|operations|manager|management|lead|director|head)\b/, "Manager"],
  [/\b(recruiter|recruiting|talent|hr|people)\b/, "People / HR"],
  [/\b(lawyer|legal|counsel)\b/, "Legal"],
  [/\b(doctor|nurse|clinician|pharmacist)\b/, "Healthcare"],
  [/\b(devrel|advocate|evangelist)\b/, "DevRel"],
  [/\b(freelance|freelancer|indie)\b/, "Freelancer"],
];

export function matchRoles(text: string): string[] {
  const t = text.toLowerCase();
  return ROLE_ONTOLOGY.filter(([re]) => re.test(t)).map(([, label]) => label).slice(0, 3);
}

// Keywords in "what are you building" → suggested "Working on" topics.
const BUILD_ONTOLOGY: [RegExp, string][] = [
  [/\b(ai|llm|llms|gpt|agents?|ml|models?|chatbot|rag|prompts?)\b/, "AI"],
  [/\b(plants?|garden|gardening|farm|farming)\b/, "Plants"],
  [/\b(sensors?|iot|arduino|raspberry|esp32|hardware|3d print\w*|devices?)\b/, "Hardware"],
  [/\b(games?|gaming)\b/, "Games"],
  [/\b(apps?|mobile|ios|android)\b/, "Apps"],
  [/\b(robots?|robotics|drones?)\b/, "Robotics"],
  [/\b(music|audio|songs?|podcasts?)\b/, "Music"],
  [/\b(health|fitness|medical|wellness|sleep)\b/, "Health"],
  [/\b(fintech|payments?|finance|money|budget\w*|invest\w*)\b/, "Fintech"],
  [/\b(education|edtech|learning|students?|teaching|courses?)\b/, "Education"],
  [/\b(climate|energy|solar|sustainab\w*|recycl\w*)\b/, "Climate"],
  [/\b(data|analytics|dashboards?|visuali[sz]\w*)\b/, "Data"],
  [/\b(crypto|web3|blockchain)\b/, "Web3"],
  [/\b(food|recipes?|cooking|restaurants?)\b/, "Food"],
  [/\b(travel|trips?)\b/, "Travel"],
  [/\b(hdb|home|homes|housing|corridor|smart home)\b/, "Home"],
  [/\b(websites?|web|saas|extension)\b/, "Web"],
  [/\b(automat\w*|workflows?|scripts?)\b/, "Automation"],
  [/\b(community|events?|networking|social)\b/, "Community"],
  [/\b(startup|business|side project|side hustle)\b/, "Startup"],
  [/\b(photos?|photography|camera|video)\b/, "Media"],
];

const STOP = new Set(
  "a an the for my our your to of in on at with and or but from into that this it its is are be just some new small little thing stuff something nothing idea ideas things using make making build building app tool".split(" "),
);

export function suggestBuildingTopics(text: string): string[] {
  const t = text.toLowerCase();
  const found = BUILD_ONTOLOGY.filter(([re]) => re.test(t)).map(([, label]) => label);
  if (found.length < 2) {
    for (const w of t.match(/[a-z][a-z-]{3,}/g) ?? []) {
      if (found.length >= 3) break;
      const label = w[0].toUpperCase() + w.slice(1);
      const coveredByOntology = BUILD_ONTOLOGY.some(([re]) => re.test(w));
      if (!STOP.has(w) && !coveredByOntology && !found.some((f) => norm(f) === w)) found.push(label);
    }
  }
  return found.slice(0, 4);
}

export function participantTopics(p: Participant): Topic[] {
  const out: Topic[] = [];
  const seen = new Set<string>();
  const add = (kind: TopicKind, labels: string[] | null | undefined) => {
    for (const label of labels ?? []) {
      const key = topicKey(kind, label);
      if (!label.trim() || seen.has(key)) continue;
      seen.add(key);
      out.push({ kind, label, key });
    }
  };
  add("from", p.country ? [p.country] : []);
  add("works", p.works_as);
  add("uses", p.agents);
  add("into", [...(p.into_topics ?? []), ...(p.interests ?? [])]);
  add("building", p.working_on_topics);
  return out;
}

export function normalizeLinkedIn(raw: string): string | null | "invalid" {
  const v = raw.trim();
  if (!v) return null;
  const m = v.match(/^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/([^/?#\s]+)\/?(?:[?#].*)?$/i);
  return m ? `https://www.linkedin.com/in/${m[1]}` : "invalid";
}

export const topicNodeId = (key: string) => `t:${key}`;

// "Curious but haven't tried" / "Nope, not for me" describe not using an agent, so they never link people.
// They still show on the person's own card.
export const isLinkTopic = (t: Topic) => !(t.kind === "uses" && AGENTS_NOT_YET.includes(t.label));
