import type { LucideIcon } from "lucide-react";
import { BookOpen, Briefcase, Building2, Landmark, Scale, Users } from "lucide-react";

export interface UseCase {
  id: string;
  title: string;
  audience: string;
  summary: string;
  folder: string;
  icon: LucideIcon;
  questions: string[];
  outcome: string;
  tags: string[];
}

export const USE_CASES: UseCase[] = [
  {
    id: "consultancy",
    title: "Discovery, proposals and scope",
    audience: "Independent consultants",
    summary:
      "Index a past engagement and answer the questions a new one raises — pricing precedent, how the last phase went, which deliverables the client actually accepted.",
    folder: "~/Clients/Acme/Engagements/2025-Q4",
    icon: Briefcase,
    questions: [
      "What did we charge for the discovery phase last time?",
      "Which deliverables did the client sign off without changes?",
      "Where did the scope creep come from?",
    ],
    outcome:
      "You quote from your own history instead of from memory, and the proposal you send carries the evidence behind the number.",
    tags: ["Proposals", "Precedent", "Scope"],
  },
  {
    id: "agency",
    title: "Briefs, past work and precedent",
    audience: "Design and engineering agencies",
    summary:
      "Keep every brief, deck and set of notes in one folder. Ask what the last three projects in this sector actually shipped, and get the answer with the source document attached.",
    folder: "~/Studio/Projects",
    icon: Building2,
    questions: [
      "What did we charge the fintech client for the same scope?",
      "Which brief mentioned the accessibility requirement?",
      "How did we handle the scope change on the rebrand?",
    ],
    outcome:
      "New work starts from a documented precedent instead of a blank document, and everyone on the team draws on the same history.",
    tags: ["Briefs", "Estimates", "Precedent"],
  },
  {
    id: "accounting",
    title: "Engagement letters and client records",
    audience: "Accountants and bookkeepers",
    summary:
      "Index the paperwork you already keep for each client — engagement letters, schedules, notes — and get a precise answer about what was agreed and when.",
    folder: "~/Clients/Records",
    icon: Landmark,
    questions: [
      "What was the fee arrangement for this client last year?",
      "Which engagement letter mentions the year-end deadline?",
      "What did the client ask us to do about the lease?",
    ],
    outcome:
      "A precise, sourced answer to a question you would otherwise have answered by opening four folders and hoping.",
    tags: ["Records", "Compliance", "Billing"],
  },
  {
    id: "legal",
    title: "Contract review and clause precedent",
    audience: "Contract and commercial lawyers",
    summary:
      "Index your precedent agreements and clause library, then ask what your own past drafting says about a clause you are about to propose.",
    folder: "~/Matters/Precedent",
    icon: Scale,
    questions: [
      "How did we word the limitation of liability last time?",
      "Which agreement has the same termination clause?",
      "What indemnity language did the client accept?",
    ],
    outcome:
      "Your own precedent, retrieved in seconds and quoted back to you, instead of reconstructed from a dozen past matters.",
    tags: ["Precedent", "Clauses", "Review"],
  },
  {
    id: "writing",
    title: "Source material and voice",
    audience: "Writers, editors and strategists",
    summary:
      "Index your research, transcripts and published work. Ask what you have already said about a subject, and get the quotes back with their sources.",
    folder: "~/Writing/Research",
    icon: BookOpen,
    questions: [
      "What did I write about remote work in 2023?",
      "Which interview mentioned the client's competitor?",
      "What did I say about the pricing model?",
    ],
    outcome:
      "You can check your own record before you publish, and reuse the strongest line you already wrote instead of writing a new one.",
    tags: ["Research", "Quotes", "Voice"],
  },
  {
    id: "talent",
    title: "Candidate notes and role briefs",
    audience: "Recruiters and talent advisors",
    summary:
      "Keep candidate notes, client briefs and role histories together, and ask the question a hiring manager always asks: what did we already agree, and when?",
    folder: "~/Placements/2026",
    icon: Users,
    questions: [
      "What did the client say they were looking for in the brief?",
      "What was the salary band agreed for the last placement?",
      "Which candidate mentioned relocation?",
    ],
    outcome:
      "Every commitment made to a client is on the record, findable, and attributable to the conversation it came from.",
    tags: ["Briefs", "Placements", "Notes"],
  },
];
