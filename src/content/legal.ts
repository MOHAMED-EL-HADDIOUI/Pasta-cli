export interface LegalSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface LegalCta {
  eyebrow: string;
  title: string;
  body: string;
  actionLabel: string;
  actionTo: string;
}

export interface LegalDocument {
  title: string;
  eyebrow: string;
  summary: string;
  updated: string;
  sections: LegalSection[];
  /** The one thing a reader can do about this document. */
  cta: LegalCta;
}

export const PRIVACY: LegalDocument = {
  title: "Privacy Policy",
  eyebrow: "Legal",
  summary:
    "The short version: your documents stay on your machine. Everything below describes that in detail, and describes the small amount of data that exists on our side if you ever create an account.",
  updated: "2026-10-02",
  sections: [
    {
      heading: "What stays on your machine",
      paragraphs: [
        "Pasta is local-first. The files you index, the passages extracted from them, the vector index built from those passages, the chat history and the drafts you write are all created on your own computer and are never transmitted to us.",
        "There is no upload step in the product. The local service reads the files you approve through the manifest, embeds them with a model that runs locally, and stores the result in a directory under your own user profile. Deleting that directory removes the knowledge completely.",
      ],
    },
    {
      heading: "What the local service accepts",
      paragraphs: [
        "The local service listens on the loopback interface only. Requests must carry the matching capability token, compared in constant time, and requests whose Host header is not loopback are refused so that a hostile web page cannot reach it through your browser.",
        "There are two capabilities: one that can read the indexed corpus and one that can add to it. The second is held only by the desktop host and is never handed to the interface.",
      ],
    },
    {
      heading: "Credential-shaped content",
      paragraphs: [
        "Before text is stored, credential-shaped strings are redacted from it — API tokens, PEM blocks and secret-looking configuration fields. The same filter is applied to the prompt, the retrieved passages, the generated answer and each streamed token.",
        "This filter recognises shapes rather than meanings. It reduces the risk of a secret travelling through the system; it does not make it safe to index a folder full of credentials. Please keep real credentials out of the folders you index.",
      ],
    },
    {
      heading: "What we collect if you create an account",
      paragraphs: [
        "An account stores the email address you register with, a hashed password, and the subscription and licence records associated with it. Payment details are handled by the payment processor and are not stored by us.",
        "The account service deliberately cannot be used to check whether an email address is registered: a registration request answers identically whether or not the address already exists.",
      ],
    },
    {
      heading: "No telemetry",
      paragraphs: [
        "Pasta collects no usage analytics, no crash reports, no device identifiers and no anonymous identifiers. We cannot tell how many workspaces you have or what you asked about them, because that information is never sent.",
      ],
    },
    {
      heading: "Third parties in the loop",
      paragraphs: [
        "The language model runs locally through Ollama. The embedding model is downloaded once from a public model repository and then runs on your machine. Neither sends your content anywhere once installed.",
        "The support form opens your own email client with the message you wrote. The message is not delivered to us until you send it, and it travels through your email provider.",
      ],
    },
    {
      heading: "Your rights",
      paragraphs: [
        "Because your documents never reach us, there is nothing for us to hand over or delete — the data is yours on your disk, and you can remove it yourself at any time.",
        "For account data, you can ask for a copy, a correction or a deletion by writing to the address on the support page. We respond to such requests within 30 days.",
      ],
    },
    {
      heading: "Children",
      paragraphs: [
        "Pasta is a professional tool and is not directed at children. We do not knowingly collect personal information from anyone under 16.",
      ],
    },
    {
      heading: "Changes",
      paragraphs: [
        "If this policy changes materially, the updated date at the top changes with it. Because the product itself sends nothing anywhere, most changes to this policy will concern the account service rather than the desktop application.",
      ],
    },
  ],
  cta: {
    eyebrow: "Questions",
    title: "Unsure whether a folder is safe to index?",
    body: "If you are not sure what the local service will and will not read, or what the account service does with the details you give it, ask. A person answers, and the answer goes into this page.",
    actionLabel: "Go to support",
    actionTo: "/support",
  },
};

export const TERMS: LegalDocument = {
  title: "Terms of Service",
  eyebrow: "Legal",
  summary:
    "The agreement covering your use of the Pasta desktop application and, where you have an account, the cloud service.",
  updated: "2026-10-02",
  sections: [
    {
      heading: "The licence",
      paragraphs: [
        "Pasta is licensed, not sold. You may install it and use it for your own professional work. You may not resell it, redistribute it as your own product, or present it as part of a service you offer to third parties.",
      ],
    },
    {
      heading: "Your content",
      paragraphs: [
        "You keep every right you had in the documents you index. We claim no ownership over them, we licence no rights in them, and — because they never reach us — we cannot use them.",
        "You are responsible for having the right to read the files you index, and for complying with your obligations to your clients. Indexing a file does not remove any confidentiality obligation you have towards the person it belongs to.",
      ],
    },
    {
      heading: "Acceptable use",
      paragraphs: [
        "Do not use Pasta to store or retrieve material you have no right to store or retrieve, and do not use it to produce answers that misrepresent what your documents actually say.",
      ],
      bullets: [
        "No unlawful material, and nothing you are contractually barred from sharing",
        "No attempt to bypass the local service's access controls",
        "No attempt to use the service to attack a third party's systems",
        "No automated bulk activity against the account service",
      ],
    },
    {
      heading: "Answers and drafts",
      paragraphs: [
        "Answers come from a language model running on your machine, grounded in passages retrieved from your index. They can be wrong, incomplete or subtly misleading, and the passages are shown with them so you can check.",
        "Drafts are starting points for a professional to edit. A generated document is not legal, financial or tax advice, and it is not a substitute for your own judgement. Check every citation before you rely on it.",
      ],
    },
    {
      heading: "The account service",
      paragraphs: [
        "The cloud service handles accounts, subscriptions and licence keys. It does not receive, hold or process your documents, and it is not a backup for your index.",
        "Subscriptions renew automatically until cancelled and can be cancelled at any time from your account. Access to cloud-side features ends at the end of the paid period.",
      ],
    },
    {
      heading: "Availability and third-party models",
      paragraphs: [
        "The desktop application depends on software you run yourself — most importantly the local model service. If that service is unavailable, Pasta degrades to showing the retrieved passages without a written answer. We do not control third-party model availability and cannot guarantee uptime of components we do not ship.",
      ],
    },
    {
      heading: "Warranty and liability",
      paragraphs: [
        "Pasta is provided as-is. To the extent the law allows, we disclaim implied warranties of merchantability, fitness for a particular purpose and non-infringement.",
        "Our aggregate liability arising from your use of Pasta is limited to the greater of the amount you paid for the service in the twelve months before the claim, or the amount you are required to pay under the applicable law. Nothing in these terms excludes liability that cannot be excluded.",
      ],
    },
    {
      heading: "Changes to these terms",
      paragraphs: [
        "We may update these terms. Material changes take effect from the date shown at the top of this page, and continuing to use Pasta after that date means you accept them.",
      ],
    },
  ],
  cta: {
    eyebrow: "Questions",
    title: "Something in here unclear?",
    body: "These terms are short because the product is narrow. If a clause does not make sense, or you think it does not fit the work you are doing, ask before you rely on it.",
    actionLabel: "Go to support",
    actionTo: "/support",
  },
};

export const ABOUT_MISSION =
  "Let a consultant answer hard questions from a client's own files, without ever handing those files to somebody else's computer.";

export const ABOUT_VISION =
  "A small, local-first workspace where the evidence is always one click away — trusted enough to point at confidential material, and legible enough to keep using years later.";

export const ABOUT_OBJECTIVES: string[] = [
  "Make the secure option the easy one — a consultant should never have to choose between answering questions and protecting the client.",
  "Keep every retrieval auditable — an answer should be traceable to the exact passage it came from.",
  "Work on the hardware the user already owns, and keep working when the network does not.",
  "Stay small enough to understand: a service that indexes, retrieves and answers, and nothing else.",
];

export const ABOUT_BACKGROUND: string[] = [
  "Pasta started from a recurring, unglamorous problem. The files a consultant needs to answer a question are scattered across a client folder, a shared drive and a set of notes — and the tools that can read them all want the files themselves.",
  "The cloud options are good at retrieval and bad at confidentiality, which is exactly backwards for the material a consultant is paid to protect. The local options keep the files, but make you build the plumbing yourself.",
  "So Pasta took the local option seriously: a real retrieval pipeline — chunking, embeddings, a vector store, a model — running on the user's own machine, with the guard rails that make it safe to point at a client's folder. The cloud service exists for accounts and billing; it never holds your corpus.",
  "What is left is the part that matters: an answer you can open, check and act on.",
];

export const ABOUT_PRINCIPLES: { title: string; body: string }[] = [
  {
    title: "Show the evidence",
    body: "An answer without a passage you can open is a rumour. Every claim Pasta makes comes with the text it was drawn from.",
  },
  {
    title: "Refuse by default",
    body: "The manifest skips secret-shaped files before you approve them, the service refuses requests without a token, and it refuses non-loopback hosts. Safe behaviour is the default state, not a setting you opt into.",
  },
  {
    title: "Say when it failed",
    body: "If the model cannot be reached, Pasta says so and shows the retrieved passages instead. A degraded answer labelled as degraded beats a confident answer that is wrong.",
  },
  {
    title: "Keep it small",
    body: "One desktop app, one local service, one local model. Every feature has to justify its place in a product that a solo consultant has to be able to run and trust.",
  },
];
