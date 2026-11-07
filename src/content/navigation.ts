export interface NavItem {
  label: string;
  to: string;
  description: string;
}

/** The header navigation. The footer reuses it, split into two columns. */
export const PRIMARY_NAV: NavItem[] = [
  { label: "Home", to: "/", description: "What Pasta is and what it does for you" },
  { label: "Features", to: "/features", description: "Everything the workspace can do" },
  { label: "Use cases", to: "/use-cases", description: "How consultants use it day to day" },
  { label: "Guides", to: "/guides", description: "Short, practical write-ups" },
  { label: "About", to: "/about", description: "Why this exists" },
  { label: "FAQ", to: "/faq", description: "Straight answers" },
  { label: "Support", to: "/support", description: "Get help or get in touch" },
];

export const LEGAL_NAV: NavItem[] = [
  { label: "Privacy", to: "/privacy", description: "What stays on your machine" },
  { label: "Terms", to: "/terms", description: "The agreement you accept" },
];
