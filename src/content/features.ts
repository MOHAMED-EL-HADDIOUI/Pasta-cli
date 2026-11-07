import type { LucideIcon } from "lucide-react";
import {
  FileCheck2,
  Fingerprint,
  FolderOpen,
  Gauge,
  GraduationCap,
  Layers,
  Lock,
  PenLine,
  ScrollText,
  ShieldCheck,
  Sparkles,
  WifiOff,
} from "lucide-react";

/**
 * Every word of the site's copy lives here, not inside the page components.
 * A page is a layout; the content is data. Editing a sentence should never
 * mean touching a component.
 */

export interface Feature {
  id: string;
  title: string;
  kicker: string;
  summary: string;
  detail: string;
  icon: LucideIcon;
  bullets: string[];
  /** A short, concrete claim shown on the card. */
  proof: string;
}

export const FEATURES: Feature[] = [
  {
    id: "local-indexing",
    title: "Your files, indexed locally",
    kicker: "Nothing uploaded",
    summary:
      "Point Pasta at a client folder. It reads the files on this machine, builds a private search index under your own profile, and never sends a byte of the corpus anywhere.",
    detail:
      "Pasta ships a small local service — the sidecar — that does the reading, embedding and retrieval on your own hardware. Files are chunked into 800-character passages with a 100-character overlap, embedded with a compact local sentence-transformer, and stored in a vector database under your home directory. There is no upload step, because there is no server to upload to.",
    icon: Layers,
    bullets: [
      "Reads only the files you approve, one by one",
      "Embeddings computed on-device with a pinned local model",
      "Index lives in your profile, not in a cloud bucket",
    ],
    proof: "0 files uploaded",
  },
  {
    id: "citations",
    title: "Answers that show their sources",
    kicker: "Grounded by default",
    summary:
      "Every answer is assembled from passages it retrieved, and it shows you which file each claim came from — with the exact snippet, not a vague reference.",
    detail:
      "Pasta searches the index, takes the five most relevant passages, and hands them to the local model as the only context it is allowed to use. When it answers, the passages come back with it, so you can check the reasoning rather than trust it. If the model cannot be reached, Pasta says so plainly instead of inventing an answer.",
    icon: FileCheck2,
    bullets: [
      "Top-five passages retrieved per question",
      "File name and snippet shown with every citation",
      "An explicit flag when the model could not be reached",
    ],
    proof: "5 passages per answer",
  },
  {
    id: "manifest",
    title: "You approve the manifest",
    kicker: "Nothing indexes itself",
    summary:
      "Before a single file is read, Pasta shows you the resolved list — and what it skipped, and why. You decide what goes in.",
    detail:
      "Indexing starts with a manifest: the exact files that would be read, resolved from the folder you chose. Hidden files, symbolic links, credential directories such as .ssh and .aws, and key-material files are filtered out before you ever see the list, and the counts for both what was included and what was skipped are reported when the run finishes.",
    icon: ScrollText,
    bullets: [
      "A reviewed list before anything is read",
      "Symlinks, hidden files and secret paths skipped",
      "Skipped files reported with their reason",
    ],
    proof: "Review before read",
  },
  {
    id: "redaction",
    title: "Secrets are filtered out",
    kicker: "On the way in and out",
    summary:
      "Credential-shaped strings are stripped out of the text before it is stored, and the same filter runs again on everything that leaves the machine.",
    detail:
      "One redaction filter is applied at four points: the text that becomes a prompt, the retrieved chunks that become citations, the model's answer, and each streamed token. API keys, PEM blocks and secret-looking configuration fields never enter the index, and they never leave it either. It is one filter used everywhere, not four that can drift apart.",
    icon: Fingerprint,
    bullets: [
      "Tokens, keys and PEM blocks stripped before storage",
      "The same filter on prompts, citations, answers and tokens",
      "Credential folders and key material refused outright",
    ],
    proof: "4 egress points",
  },
  {
    id: "streaming",
    title: "Answers that stream, and stop",
    kicker: "Interruptible",
    summary:
      "Answers arrive word by word so you can read them while they land, and one click cuts the stream off. Nothing runs on after you leave a conversation.",
    detail:
      "The chat stream bypasses the desktop shell and talks to the local service directly, parsing server-sent events frame by frame. Citations and fallback flags arrive with the final frame. Pressing Stop aborts the request mid-sentence, and the conversation is written to local storage when the stream ends — not on every token — so navigating away mid-answer still keeps what was said.",
    icon: Gauge,
    bullets: [
      "Token-by-token streaming with a live caret",
      "Stop aborts the request immediately",
      "History saved at the end, not on every token",
    ],
    proof: "Cancellable",
  },
  {
    id: "drafting",
    title: "Drafts from your notes",
    kicker: "Grounded documents",
    summary:
      "Write client notes, pick a document type, and get a draft written from those notes plus the indexed files — not from the model's imagination.",
    detail:
      "The draft section takes a document type and a set of client notes and asks the local model to write the document from the notes together with the passages it retrieved from the index. The result is a starting point you edit, in the same workspace, with the same citations available behind it.",
    icon: PenLine,
    bullets: [
      "Proposals, contracts and briefs from your own notes",
      "Written against the indexed files, not around them",
      "A first draft to edit, not a final answer",
    ],
    proof: "Notes + corpus",
  },
  {
    id: "isolation",
    title: "One client, one silo",
    kicker: "Workspace isolation",
    summary:
      "Each client gets their own collection, their own history and their own token-scoped capabilities. Acme's files can never appear in Lumen's answers.",
    detail:
      "Every workspace owns a separate vector collection, keyed by a slug and a hash of its identifier so that two clients with the same name — or names differing only in case — never collide. Chat history is stored per workspace the same way. The local service also holds two separate capabilities: one that can read the corpus and one that can only add to it.",
    icon: ShieldCheck,
    bullets: [
      "A separate collection and history per workspace",
      "Two capabilities: read-corpus and write-index",
      "Non-loopback requests refused outright",
    ],
    proof: "Per-workspace silo",
  },
  {
    id: "offline",
    title: "Works with the cable unplugged",
    kicker: "Local models",
    summary:
      "The model runs on your machine through Ollama. Once the models are downloaded, Pasta answers questions with no internet connection at all.",
    detail:
      "Answers come from a local Ollama instance rather than a hosted API, so the prompts, the passages and the replies stay on the machine. Pasta will also work with the model switched off — it falls back to a clearly labelled local excerpt and tells you the model was unavailable, rather than failing quietly.",
    icon: WifiOff,
    bullets: [
      "Local model through Ollama — no hosted API in the loop",
      "Unreachable model degrades to a labelled excerpt",
      "No telemetry, no usage reporting, no crash reports",
    ],
    proof: "Airplane mode ready",
  },
];

export interface Step {
  title: string;
  body: string;
  icon: LucideIcon;
}

export const HOW_IT_WORKS: Step[] = [
  {
    title: "Choose a client folder",
    body: "Pick the folder that holds one client's material. Pasta resolves it into a list of files, skipping anything hidden, linked or credential-shaped.",
    icon: FolderOpen,
  },
  {
    title: "Approve what gets indexed",
    body: "You see the manifest before a file is read. Approve it and the folder is chunked, embedded and indexed locally.",
    icon: FileCheck2,
  },
  {
    title: "Ask, and read the sources",
    body: "Questions are answered from your corpus with the passages attached, so you can check the answer instead of trusting it.",
    icon: Sparkles,
  },
];

export interface Stat {
  value: string;
  label: string;
  detail: string;
}

export const STATS: Stat[] = [
  {
    value: "0",
    label: "files uploaded",
    detail: "Indexing and answering both happen on this machine.",
  },
  {
    value: "100%",
    label: "local models",
    detail: "Answers come from Ollama on your hardware, not a hosted API.",
  },
  {
    value: "2",
    label: "separate capabilities",
    detail: "One token can read the corpus. Only another can add to it.",
  },
  {
    value: "1",
    label: "folder per client",
    detail: "Every workspace is its own collection, with its own history.",
  },
];

export interface ValueProp {
  title: string;
  body: string;
  icon: LucideIcon;
}

export const VALUE_PROPS: ValueProp[] = [
  {
    title: "Confidentiality by architecture",
    body: "Client files are the most sensitive thing a consultant owns. Pasta's answer is not a promise but a shape: the corpus never leaves the disk.",
    icon: Lock,
  },
  {
    title: "Answers you can check",
    body: "A retrieved passage you can open beats an answer you have to trust. Citations are the product, not a footnote.",
    icon: FileCheck2,
  },
  {
    title: "Small by design",
    body: "One desktop app, one local service, one local model. No queue, no upload pipeline, no per-seat billing to get started.",
    icon: GraduationCap,
  },
];
