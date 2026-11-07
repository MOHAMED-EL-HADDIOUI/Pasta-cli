export interface Workspace {
  id: string;
  name: string;
  path: string;
  createdAt: string;
  indexedCount: number;
}

export interface Citation {
  source: string;
  snippet: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
}
