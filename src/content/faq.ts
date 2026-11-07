export interface FaqItem {
  question: string;
  answer: string;
}

export interface FaqGroup {
  id: string;
  title: string;
  items: FaqItem[];
}

export const FAQ_GROUPS: FaqGroup[] = [
  {
    id: "getting-started",
    title: "Getting started",
    items: [
      {
        question: "What do I actually need to run Pasta?",
        answer:
          "The desktop app and Python are handled for you. Beyond that you need Ollama running locally with a chat model pulled — llama3.2:3b is the default — and a folder of files you are allowed to read. Everything else, including the embedding model, is downloaded on first use.",
      },
      {
        question: "How long does indexing take?",
        answer:
          "A few hundred files takes a minute or two on a laptop; the slow part is embedding, which is CPU-bound and happens on your machine. Indexing a very large folder can take several minutes, and the interface stays responsive throughout so you can keep working.",
      },
      {
        question: "What file types can it read?",
        answer:
          "Plain text, Markdown, source code, JSON, YAML, CSV, PDFs, Word documents and Office formats. Word archives that declare a DTD or entities are rejected on purpose — they are a well-known way to attack a document parser.",
      },
      {
        question: "Do I have to index a whole folder?",
        answer:
          "No. You pick a folder, then approve the resolved manifest — the actual list of files — before anything is read. You can re-run the preview and index a subset if you want a narrower corpus.",
      },
    ],
  },
  {
    id: "privacy",
    title: "Privacy and data",
    items: [
      {
        question: "Do my files leave my computer?",
        answer:
          "No. Reading, embedding, searching and answering all happen on your machine. There is no upload step in the product, because there is no service that receives the upload.",
      },
      {
        question: "What about the cloud service?",
        answer:
          "It exists for accounts, subscriptions and licence keys. It does not hold your corpus, and the desktop application does not call it today. Signing in does not move your files.",
      },
      {
        question: "Is there any telemetry?",
        answer:
          "None. No usage counters, no crash reports, no anonymous identifiers. The only thing that leaves your machine is what you type into a support form.",
      },
      {
        question: "What happens if a client file contains an API key?",
        answer:
          "Credential-shaped strings are stripped out before the text is stored, and the same filter runs on the prompt, the retrieved chunks, the answer and each streamed token. It recognises shapes rather than meanings, so keep real credentials out of the folder regardless.",
      },
      {
        question: "Where is my data stored?",
        answer:
          "The vector index and chat history live in a directory under your own profile. The workspace list — names, ids and the paths you chose — lives in the interface's local storage. Delete the data directory and the knowledge is gone.",
      },
    ],
  },
  {
    id: "how-it-works",
    title: "How it works",
    items: [
      {
        question: "Why does it only use five passages per question?",
        answer:
          "Because that is what a small local model can use well. Five passages is enough context to answer a specific question and few enough that the model does not dilute them. It is a deliberate budget, not a limitation of the search.",
      },
      {
        question: "Why did an answer come back as a fallback?",
        answer:
          "That flag means the model could not be reached — usually Ollama is not running, or the model name does not match one you have pulled. Pasta returns the retrieved excerpts instead of failing, and labels them so you know what you are looking at.",
      },
      {
        question: "Can one client's files appear in another's answers?",
        answer:
          "No. Each workspace has its own vector collection, so the other workspace is not in the search space at all. The collection key includes a hash of the workspace id, so two clients with the same name — even names differing only in case — never collide.",
      },
      {
        question: "Do I need a good GPU?",
        answer:
          "No. The embedding model is small and runs on the CPU in milliseconds per passage. A 3B chat model is comfortable on a typical laptop. A GPU helps if you index tens of thousands of files or run a larger model.",
      },
    ],
  },
  {
    id: "account",
    title: "Account and billing",
    items: [
      {
        question: "Do I need an account to use the desktop app?",
        answer:
          "No. Every local feature — indexing, chat, drafting, history — works without an account. An account is only needed for cloud-side features such as subscription management and licence keys.",
      },
      {
        question: "Can I use Pasta without paying?",
        answer:
          "Yes. The local application is fully functional on its own. The cloud service is separate, and pricing for it is published on its own page.",
      },
      {
        question: "Can I export or delete my data?",
        answer:
          "Yes. Your workspaces, index and history are local files you own; removing the data directory removes them completely. For cloud-side data, contact support and it will be deleted on request.",
      },
    ],
  },
  {
    id: "troubleshooting",
    title: "Troubleshooting",
    items: [
      {
        question: "The sidecar fails to start. What do I check?",
        answer:
          "The sidecar writes its output to a log file in your profile's log directory rather than to the terminal, so the error you would normally see is being hidden from you. Read that file — it has the actual Python traceback.",
      },
      {
        question: "Answers are vague or miss the point.",
        answer:
          "Usually the question, not the index. Name the client and the subject, ask one thing at a time, and anchor it in a timeframe the folder actually covers. The 'Questions that retrieve well' guide covers this in detail.",
      },
      {
        question: "Indexing says it skipped most of my files.",
        answer:
          "That is the manifest doing its job — hidden files, symbolic links, credential directories and key material are excluded before you approve the list. The run reports the skipped files and the reason for each.",
      },
      {
        question: "Can I use Pasta while offline?",
        answer:
          "Yes, once the models are downloaded. Everything the app does is local, so a disconnected machine behaves exactly like a connected one.",
      },
    ],
  },
];
