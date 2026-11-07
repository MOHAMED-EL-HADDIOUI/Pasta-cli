/**
 * Where a reader can reach us, and what they can ask about. The support
 * page builds its contact cards and its form from this, so the address and
 * the topic list live in exactly one place.
 */
export const SUPPORT_EMAIL = "support@pasta.app";

export interface SupportTopic {
  value: string;
  label: string;
}

export const SUPPORT_TOPICS: SupportTopic[] = [
  { value: "problem", label: "Something is not working" },
  { value: "feature", label: "A feature request" },
  { value: "privacy", label: "A privacy question" },
  { value: "licensing", label: "Licences and accounts" },
  { value: "other", label: "Something else" },
];

export function topicLabel(value: string): string {
  const found = SUPPORT_TOPICS.find((topic) => topic.value === value);
  return found ? found.label : "Something else";
}
