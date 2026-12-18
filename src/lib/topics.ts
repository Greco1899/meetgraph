import type { Participant } from "./supabase";
import { answersOf, norm, type Question } from "./questions";

/** A topic node: the answer `label` to question `kind` (a question id). */
export type TopicKind = string;
export type Topic = { kind: TopicKind; label: string; key: string };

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

/** Topics a text answer suggests, before the person reviews them. */
export function suggestTags(tagger: Question["tagger"], text: string): string[] {
  if (tagger === "roles") return matchRoles(text);
  if (tagger === "projects") return suggestBuildingTopics(text);
  return [];
}

/** Topic merges the organiser approved: topic key → the label it shows as (events.topic_aliases). */
export type TopicAliases = Record<string, string>;

/** The one place a person becomes topics: every answer to a topic question, in question order. */
export function participantTopics(p: Participant, questions: Question[], aliases?: TopicAliases | null): Topic[] {
  const answers = answersOf(p);
  const out: Topic[] = [];
  const seen = new Set<string>();
  for (const q of questions) {
    if (!q.topic) continue;
    const a = answers[q.id];
    const labels = q.type === "text" ? a?.tags : a?.picks;
    for (const raw of labels ?? []) {
      const label = aliases?.[topicKey(q.id, raw)] ?? raw;
      const key = topicKey(q.id, label);
      if (!label.trim() || seen.has(key)) continue;
      seen.add(key);
      out.push({ kind: q.id, label, key });
    }
  }
  return out;
}

export const topicNodeId = (key: string) => `t:${key}`;
