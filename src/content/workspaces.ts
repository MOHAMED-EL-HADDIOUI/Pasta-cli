export const WORKSPACE_LIBRARY_COPY = {
  eyebrow: "Your local library",
  title: "Workspaces",
  description:
    "Keep each client’s files and answers in a separate local workspace. Choose what to index, then verify answers against their sources.",
  localStatus: "Stored on this device",
};

export const USE_CASE_FLOW = [
  { step: "01", label: "Choose a client folder" },
  { step: "02", label: "Ask a specific question" },
  { step: "03", label: "Check the cited source" },
] as const;
