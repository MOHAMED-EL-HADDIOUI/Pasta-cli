export interface GuideBlock {
  /** A paragraph of prose. */
  body: string;
  /** An optional list rendered as a bulleted set under the paragraph. */
  points?: string[];
  /** An optional callout rendered with the brand's accent colour. */
  note?: string;
}

export interface GuideSection {
  heading: string;
  blocks: GuideBlock[];
}

export interface Guide {
  slug: string;
  title: string;
  category: string;
  summary: string;
  /** Reading time in minutes. */
  minutes: number;
  updated: string;
  sections: GuideSection[];
}

export const GUIDE_CATEGORIES = [
  "Getting started",
  "How it works",
  "Privacy",
  "Tips",
] as const;

export const GUIDES: Guide[] = [
  {
    slug: "how-local-retrieval-works",
    title: "How local-first retrieval actually works in Pasta",
    category: "How it works",
    summary:
      "What happens between pointing Pasta at a folder and getting a cited answer — the chunking, the embeddings, the vector search and the model, in that order.",
    minutes: 6,
    updated: "2026-09-14",
    sections: [
      {
        heading: "The shape of the pipeline",
        blocks: [
          {
            body: "Pasta's pipeline has four stages and each one is easy to describe, which is the point: nothing about it is magic, so nothing about it is surprising.",
          },
          {
            body: "First the files are read and split into passages. Then each passage is turned into a vector. Then a question is turned into a vector, and the closest passages are found. Finally those passages — and only those — are given to a language model, which writes the answer.",
          },
          {
            body: "The order matters, because the model is deliberately the last step and the smallest one. It is asked to write, not to know.",
          },
        ],
      },
      {
        heading: "Chunking",
        blocks: [
          {
            body: "A document is split into 800-character passages with 100 characters of overlap, and the split follows natural boundaries — paragraph first, then sentence, then word — so a passage is unlikely to end mid-thought.",
            points: [
              "800 characters per passage, 100 characters of overlap",
              "Boundaries preferred in the order paragraph → sentence → word",
              "Each passage keeps a chunk id of the form path:index",
            ],
          },
          {
            body: "The overlap exists so that a fact straddling two passages appears whole in at least one of them. Without it, a sentence that starts at character 795 would be split across two chunks and would retrieve badly for both.",
          },
        ],
      },
      {
        heading: "Embeddings and the pinned model",
        blocks: [
          {
            body: "Each passage is embedded with all-MiniLM-L6-v2, a small sentence-transformer that runs on the CPU in a few milliseconds per passage. The model revision is pinned to a specific commit.",
            note: "Changing the pinned revision silently breaks vector-space matching between an index and a query. If you change it, every workspace has to be re-indexed.",
          },
        ],
      },
      {
        heading: "Search and the five-passage budget",
        blocks: [
          {
            body: "A question is embedded with the same model, and the index returns the five closest passages by vector distance. Five is a deliberate budget: enough context to answer a specific question, few enough that a small local model is not overwhelmed.",
            points: [
              "The same embedding model for passages and for questions",
              "Cosine distance over a per-workspace vector collection",
              "Five passages returned per question, no exceptions",
            ],
          },
          {
            body: "Each workspace has its own collection, so a query against Acme can never surface a passage from Lumen — not because of a filter applied afterwards, but because the other collection is not in the search space at all.",
          },
        ],
      },
      {
        heading: "Where the model comes in",
        blocks: [
          {
            body: "Only the retrieved passages and the question reach the model, through Ollama on localhost. If Ollama is not running, Pasta does not guess: it returns the retrieved excerpts with a flag saying the model was unavailable, and the interface marks the answer as a fallback.",
            note: "A fallback answer is not an error state. It is the retrieved evidence without the prose around it, and it is labelled as such wherever it appears.",
          },
        ],
      },
    ],
  },
  {
    slug: "choosing-what-to-index",
    title: "Choosing what to index: a manifest-first guide",
    category: "Getting started",
    summary:
      "A folder is rarely the right unit of indexing. How to scope a workspace, what the manifest skips on its own, and how to keep a client's material apart.",
    minutes: 5,
    updated: "2026-09-28",
    sections: [
      {
        heading: "One client, one folder",
        blocks: [
          {
            body: "A workspace maps to exactly one client and one folder. That constraint is what makes the isolation guarantee meaningful: if Acme and Lumen shared a workspace, their collections would share a search space and every answer would need a filter to stay clean. Separate workspaces mean the isolation is structural.",
          },
          {
            body: "Give each client their own folder, even if you think of them as one client. It costs you one more folder and it removes a whole class of accidental cross-talk.",
          },
        ],
      },
      {
        heading: "What the manifest skips for you",
        blocks: [
          {
            body: "Before you see the list, the resolver has already removed anything Pasta refuses to read. You are approving what is left, not auditing everything that exists.",
            points: [
              "Symbolic links — resolved to real files, never followed",
              "Hidden files and hidden directories",
              "Credential directories: .ssh, .aws, .gnupg, .config/gh and similar",
              "Known secret files and key material by filename suffix",
              "Archives whose XML declares a DTD or entities",
            ],
          },
          {
            body: "The run reports both counts when it finishes: how many files were indexed, and how many were skipped and why. A folder that resolves to fewer files than you expected is usually a hidden directory or a symlink farm, and the skipped list tells you which.",
          },
        ],
      },
      {
        heading: "Re-indexing after a change",
        blocks: [
          {
            body: "Re-indexing deletes the stale chunks for the files you touched before writing the new ones, so a renamed or edited file does not leave two versions of the same passage in the index. You do not need to rebuild the whole workspace after every edit.",
          },
          {
            body: "If a file disappears from the folder, its chunks stay until you re-index the folder it belonged to. Re-indexing is cheap once the embeddings are cached, so the habit worth keeping is: re-index after you finish a working session, not after every keystroke.",
          },
        ],
      },
      {
        heading: "What not to index",
        blocks: [
          {
            body: "Do not index the folder that holds your password manager export, your keys, or a copy of everything you have ever received. Pasta will refuse the obvious ones, but it cannot tell the difference between a client contract and a copy of a contract you found in someone else's inbox.",
          },
          {
            body: "If a folder has material from two clients in it, split it. The five-passage budget will happily return passages from both, and the model will blend them without complaint.",
          },
        ],
      },
    ],
  },
  {
    slug: "privacy-for-client-work",
    title: "Privacy for client work: what never leaves your machine",
    category: "Privacy",
    summary:
      "The concrete mechanics behind the local-first claim — where the index lives, where the tokens are, what the cloud service does and does not hold.",
    minutes: 7,
    updated: "2026-10-02",
    sections: [
      {
        heading: "Where things live",
        blocks: [
          {
            body: "The vector index sits under your own profile — a data directory beside your local application data — keyed by workspace. Chat history is stored the same way, one file per workspace. Delete the directory and the knowledge is gone; there is no copy somewhere else to reconcile.",
          },
          {
            body: "The workspace list itself is kept in the webview's local storage. It holds names, ids and the paths you chose. It holds no file contents.",
          },
        ],
      },
      {
        heading: "The two capabilities",
        blocks: [
          {
            body: "The local service has two capabilities and therefore two tokens, both generated fresh on every launch. One of them can read the corpus; only the other can add to it.",
            points: [
              "The chat token reads the corpus and reaches the interface",
              "The index token is held only by the desktop host",
              "Requests without the matching token are refused",
              "The host compares tokens in constant time",
            ],
          },
          {
            body: "This is a security boundary, not plumbing. The read token is cached in the interface because the interface has to make chat requests; the index token never is, because only the host should be able to write to the index.",
          },
        ],
      },
      {
        heading: "What the network guard refuses",
        blocks: [
          {
            body: "The local service binds to loopback and refuses requests whose Host header is not loopback. That closes off a class of attack where a page you visit in a browser resolves a hostname to 127.0.0.1 and talks to your service on your behalf. Requests with no configured token are refused with a 503 rather than an open door.",
          },
          {
            body: "The interface can only reach the two local ports because the packaged application's content security policy says so, and it says so in exactly those terms — no wildcards, no third-party origins.",
          },
        ],
      },
      {
        heading: "Redaction, in both directions",
        blocks: [
          {
            body: "Credential-shaped strings are redacted out of text before it is stored, and the same redaction function runs on the prompt, the retrieved chunks, the model's answer and each streamed token. One filter, four call sites — so a new feature cannot accidentally skip it.",
            note: "Redaction is a safety net, not a licence. It recognises shapes, not meanings. Keep your real credentials out of the folder in the first place.",
          },
        ],
      },
      {
        heading: "What the cloud service is for",
        blocks: [
          {
            body: "Pasta has a separate cloud service for accounts, subscriptions and licence keys. It does not hold your corpus, and the desktop application does not call it today. Signing in does not move your files, and there is no plan on which it would.",
          },
          {
            body: "There is no telemetry. No usage counters, no crash reports, no anonymous identifiers. The only thing that leaves your machine is what you type into a support form.",
          },
        ],
      },
    ],
  },
  {
    slug: "questions-that-retrieve-well",
    title: "Getting better answers: writing questions that retrieve well",
    category: "Tips",
    summary:
      "Retrieval quality is mostly a question-quality problem. Concrete phrasing patterns, the five-passage budget in practice, and what to do when the answer comes back thin.",
    minutes: 6,
    updated: "2026-10-11",
    sections: [
      {
        heading: "Ask about the corpus, not about the world",
        blocks: [
          {
            body: "Pasta answers from the indexed files. A question that invites general knowledge — what is the standard rate for this kind of work — will retrieve passages about your client's rate, which may be what you want, or may be nothing at all.",
            points: [
              "Name the client, the project or the document when you can",
              "Anchor the question in a timeframe the folder contains",
              "Prefer 'what did we agree' over 'what is best'",
            ],
          },
        ],
      },
      {
        heading: "One subject per question",
        blocks: [
          {
            body: "Five passages is a small budget. A question that spans three subjects spends it badly — two of the five passages will be about the second and third subjects, and the model will try to reconcile them. Split the question, ask it three times, and read three answers.",
          },
        ],
      },
      {
        heading: "When the answer comes back thin",
        blocks: [
          {
            body: "A thin answer is a signal about the index, not about the model. The usual causes, in order of likelihood:",
            points: [
              "The passage exists but the wording does not match the question",
              "The information lives in a file that was skipped, or in one you never approved",
              "The information is spread across several files and no single passage holds it",
              "The document is mostly tables and figures, which chunk poorly",
            ],
          },
          {
            body: "The first two are fixable by rephrasing and re-indexing. The third is worth knowing about: splitting one dense spreadsheet into a summary file usually helps retrieval more than any amount of question tuning.",
          },
        ],
      },
      {
        heading: "Read the citations, every time",
        blocks: [
          {
            body: "The citation list is the honest part of the answer. If the passages do not actually support the sentence above them, the model has over-reached — and that is visible in one glance, provided you look.",
            note: "A citation that does not support the claim is the single most valuable thing you can catch. It is much cheaper to catch than to send.",
          },
        ],
      },
    ],
  },
  {
    slug: "running-ollama-locally",
    title: "Running the model locally with Ollama",
    category: "Getting started",
    summary:
      "What Pasta needs from Ollama, which models work well for grounded answers, and how to read the fallback flag when the model is not reachable.",
    minutes: 4,
    updated: "2026-09-30",
    sections: [
      {
        heading: "What Pasta expects",
        blocks: [
          {
            body: "Pasta talks to Ollama over plain HTTP on its default port, using a chat model. The default configuration is llama3.2:3b — small enough to run on a laptop, capable enough to summarise a retrieved passage and cite it.",
            points: [
              "Ollama is expected at http://localhost:11434",
              "The model name is configurable if you want something larger",
              "A chat model is required; embedding models are handled separately",
            ],
          },
        ],
      },
      {
        heading: "Choosing a model",
        blocks: [
          {
            body: "The job here is summarisation and citation, not open-ended composition — the model is given five passages and a question. A 3B to 8B chat model does that well. A larger model does not retrieve better; the retrieval happened before the model was involved.",
          },
          {
            body: "If you point Pasta at a model that is not installed, the request fails and you will see the fallback answer instead of a generated one. Check the model name matches what `ollama list` reports.",
          },
        ],
      },
      {
        heading: "The fallback flag",
        blocks: [
          {
            body: "When the model cannot be reached, Pasta returns the retrieved excerpts and marks the answer as a fallback. The interface surfaces that flag, because an excerpt list and a written answer are not the same thing and should not look the same.",
          },
          {
            body: "A fallback answer is still useful — it is the evidence, just not the prose. But it is also the fastest way to tell that your first question was too broad: if you are getting excerpts rather than an answer, rephrase.",
          },
        ],
      },
    ],
  },
];

export function findGuide(slug: string): Guide | undefined {
  return GUIDES.find((guide) => guide.slug === slug);
}
