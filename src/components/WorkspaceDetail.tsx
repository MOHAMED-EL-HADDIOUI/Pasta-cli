import { useState, useEffect, useCallback, useRef } from "react";
import {
  ArrowLeft,
  ChevronDown,
  ClipboardList,
  Copy,
  Download,
  Folder,
  FolderOpen,
  Send,
  Sparkles,
  Square,
} from "lucide-react";
import { Button } from "./ui/Button";
import { Input } from "./ui/Input";
import { Textarea } from "./ui/Textarea";
import { Select } from "./ui/Select";
import { Field } from "./ui/Field";
import { ThemeToggle } from "./ThemeToggle";
import { ProjectLogo } from "./brand/ProjectLogo";
import {
  indexWorkspace,
  chat,
  chatStream,
  startSidecar,
  healthCheck,
  previewManifest,
  type Manifest,
} from "../lib/api";
import { useWorkspaces } from "../hooks/useWorkspaces";
import { toast } from "../hooks/useToast";
import { open } from "@tauri-apps/plugin-dialog";
import { Workspace } from "../types";
import { MobileToolbar } from "./MobileToolbar";

interface WorkspaceDetailProps {
  workspace: Workspace;
  onBack: () => void;
  /**
   * Where the brand mark goes. The mark is the root of the trail, so it
   * goes home; the back arrow is the one that returns to the list.
   */
  onHome?: () => void;
}

interface ChatMessageState {
  role: "user" | "assistant";
  content: string;
  citations?: { source: string; snippet: string }[];
  timestamp: string;
  fallback?: boolean;
  cited?: boolean;
}

const chatStorageKey = (workspaceId: string) => `pasta:chat:${workspaceId}`;

function loadStoredMessages(workspaceId: string): ChatMessageState[] {
  try {
    const raw = localStorage.getItem(chatStorageKey(workspaceId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ChatMessageState[]) : [];
  } catch {
    return [];
  }
}

const baseName = (path: string) => path.split(/[\\/]/).pop() || path;

function clockOf(timestamp: string) {
  return new Date(timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/** Engine state, as one pill: colour, dot and words all agree. */
function StatusPill({ state }: { state: "error" | "ready" | "starting" }) {
  const look = {
    ready: {
      dot: "bg-[var(--success)]",
      chip: "bg-[var(--success-subtle)] text-[var(--success)]",
      label: "Local RAG ready",
    },
    starting: {
      dot: "bg-[var(--warning)] animate-pulse-slow",
      chip: "bg-[var(--warning-subtle)] text-[var(--warning)]",
      label: "Starting sidecar…",
    },
    error: {
      dot: "bg-[var(--danger)]",
      chip: "bg-[var(--danger-subtle)] text-[var(--danger)]",
      label: "Engine error",
    },
  }[state];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${look.chip}`}
      title={look.label}
    >
      <span aria-hidden="true" className={`size-1.5 rounded-full ${look.dot}`} />
      {look.label}
    </span>
  );
}

/**
 * The passages behind an answer. Collapsed by default once there are more
 * than a couple, so the answer stays the thing you read.
 */
function Citations({
  citations,
  cited,
}: {
  citations: { source: string; snippet: string }[];
  cited?: boolean;
}) {
  const [open, setOpen] = useState(citations.length <= 2);
  const heading = cited === false ? "Retrieved passages" : "Sources";

  return (
    <div className="mt-3 border-t border-[var(--line)] pt-2.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full cursor-pointer items-center gap-1.5 text-left text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-strong)]"
      >
        <ChevronDown
          aria-hidden="true"
          className={`size-3.5 transition-transform duration-[var(--motion-fast)] ease-[var(--ease)] ${
            open ? "" : "-rotate-90"
          }`}
        />
        <span>{heading}</span>
        <span className="ml-auto rounded-full bg-[var(--surface-3)] px-1.5 py-0.5 text-[0.625rem] font-bold tabular-nums text-[var(--ink-muted)]">
          {citations.length}
        </span>
      </button>

      {open && (
        <ul className="mt-2 space-y-2">
          {citations.map((c, j) => (
            <li
              key={j}
              className="flex items-start gap-2 border-l-2 border-[var(--line-strong)] py-0.5 pl-2.5"
            >
              <div className="min-w-0 flex-1">
                <span
                  title={c.source}
                  className="block truncate font-mono text-xs font-semibold text-[var(--ink)]"
                >
                  {baseName(c.source)}
                </span>
                <span className="mt-0.5 block text-xs italic leading-relaxed text-[var(--ink-muted)] line-clamp-2">
                  {c.snippet}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(`${c.source}\n${c.snippet}`);
                  toast({ title: "Citation copied", description: baseName(c.source) });
                }}
                className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] text-[var(--ink-subtle)] transition-colors hover:bg-[var(--surface-3)] hover:text-[var(--ink-strong)]"
                aria-label={`Copy citation from ${baseName(c.source)}`}
                title="Copy snippet"
              >
                <Copy className="size-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Three dots while the model is thinking — the answer is not empty yet. */
function ThinkingDots() {
  return (
    <span className="inline-flex items-center gap-1 py-1" role="status" aria-label="Thinking">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          aria-hidden="true"
          className="size-1.5 animate-pulse rounded-full bg-[var(--ink-subtle)]"
          style={{ animationDelay: `${i * 160}ms` }}
        />
      ))}
    </span>
  );
}

export function WorkspaceDetail({ workspace, onBack, onHome }: WorkspaceDetailProps) {
  const { addPath, setIndexedCount: persistIndexedCount } = useWorkspaces();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<(() => void) | null>(null);
  const messagesRef = useRef<ChatMessageState[]>([]);

  const [sidecarReady, setSidecarReady] = useState(false);
  const [sidecarError, setSidecarError] = useState<string | null>(null);
  const [indexing, setIndexing] = useState(false);
  const [indexedCount, setIndexedCount] = useState(workspace.indexedCount);
  const [localPath, setLocalPath] = useState(workspace.path);
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [manifestPath, setManifestPath] = useState("");
  const [messages, setMessages] = useState<ChatMessageState[]>(() =>
    loadStoredMessages(workspace.id),
  );
  const [input, setInput] = useState("");
  const [draft, setDraft] = useState("");
  const [draftType, setDraftType] = useState<"proposal" | "report" | "invoice">("proposal");
  const [drafting, setDrafting] = useState(false);
  const [streaming, setStreaming] = useState(false);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Persist the conversation so navigating away or restarting keeps it.
  // Skipped while a stream is running: that would write to localStorage on
  // every token.
  useEffect(() => {
    if (streaming) return;
    try {
      localStorage.setItem(chatStorageKey(workspace.id), JSON.stringify(messages));
    } catch {
      // storage full/unavailable — chat still works in memory
    }
  }, [messages, workspace.id, streaming]);

  // Leaving mid-answer still saves what was said.
  useEffect(
    () => () => {
      try {
        localStorage.setItem(
          chatStorageKey(workspace.id),
          JSON.stringify(messagesRef.current),
        );
      } catch {
        // ignore
      }
    },
    [workspace.id],
  );

  useEffect(() => {
    (async () => {
      try {
        await startSidecar();
        const health = await healthCheck();
        if (health.status === "ok") {
          setSidecarReady(true);
          toast({
            title: "Local RAG ready",
            description: "You can now ask questions about your files.",
          });
        }
      } catch (err) {
        setSidecarError(
          err instanceof Error ? err.message : "Failed to start the local AI engine.",
        );
        setSidecarReady(true);
        toast({
          variant: "destructive",
          title: "Local AI engine unavailable",
          description:
            "Indexing and chat will not work until the sidecar starts. Check the app logs.",
        });
      }
    })();
  }, []);

  const handleSelectFolder = async () => {
    try {
      const res: string | null = await open({ directory: true, multiple: false });
      if (res) {
        setLocalPath(res);
        setManifest(null);
        setManifestPath(res);
        addPath(workspace.id, res);
        // Show exactly which files will be read before anything is
        // indexed — the host resolves the manifest, the sidecar only
        // ever receives the files on it.
        const preview = await previewManifest([res]);
        setManifest(preview);
        toast({
          title: "Folder selected",
          description: `${preview.files.length} files ready to index, ${preview.skipped} skipped`,
        });
      }
    } catch (err) {
      if (err instanceof Error) {
        toast({
          variant: "destructive",
          title: "Could not preview folder",
          description: err.message,
        });
      }
    }
  };

  const handleIndex = async () => {
    if (!localPath.trim()) return;
    if (manifest && manifestPath === localPath && manifest.files.length === 0) {
      toast({ title: "No files to index", description: "Choose a folder with supported, non-hidden files." });
      return;
    }
    setIndexing(true);
    try {
      if (!manifest || manifestPath !== localPath) {
        const preview = await previewManifest([localPath]);
        setManifest(preview);
        setManifestPath(localPath);
        toast({
          title: "Review files before indexing",
          description: `${preview.files.length} files are ready. Review the list, then choose Index reviewed files.`,
        });
        return;
      }
      const res = await indexWorkspace({
        workspace_id: workspace.id,
        paths: manifest.files.map((file) => file.path),
      });
      setIndexedCount(res.indexed);
      // Write the count back to the stored workspace, or the list would go
      // on calling this workspace "not indexed yet" after a successful run.
      persistIndexedCount(workspace.id, res.indexed);
      setManifest({
        files: res.files ?? [],
        skipped: manifest.skipped + (res.skipped ?? 0),
        truncated: manifest.truncated || res.truncated,
      });
      toast({
        variant: "success",
        title: "Indexing complete",
        description: `${res.indexed} document chunks indexed from ${
          res.files?.length ?? 0
        } files for ${workspace.name}`,
      });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Indexing failed",
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setIndexing(false);
    }
  };

  const handleSend = useCallback(async () => {
    if (!input.trim() || !sidecarReady) return;
    const userMessage = input;
    const now = new Date().toISOString();
    setInput("");
    setStreaming(true);
    setMessages((prev) => [
      ...prev,
      { role: "user", content: userMessage, timestamp: now },
      { role: "assistant", content: "", citations: [], timestamp: new Date().toISOString() },
    ]);

    let streamedTokens = "";
    try {
      abortRef.current = await chatStream(
        { workspace_id: workspace.id, message: userMessage },
        (token) => {
          streamedTokens += token;
          setMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            if (last && last.role === "assistant") {
              next[next.length - 1] = { ...last, content: streamedTokens };
            }
            return next;
          });
        },
        (citations, meta) => {
          setMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            if (last && last.role === "assistant") {
              next[next.length - 1] = {
                ...last,
                citations,
                fallback: meta?.fallback,
                cited: meta?.cited,
              };
            }
            return next;
          });
          if (meta?.error) {
            toast({
              variant: "destructive",
              title: "Answer interrupted",
              description: meta.error,
            });
          }
        },
        () => {
          // Stream completed successfully
          setStreaming(false);
          abortRef.current = null;
        },
        async () => {
          setStreaming(false);
          abortRef.current = null;
          if (!streamedTokens) {
            try {
              const res = await chat({ workspace_id: workspace.id, message: userMessage });
              setMessages((prev) => {
                const next = [...prev];
                next[next.length - 1] = {
                  role: "assistant",
                  content: res.answer,
                  citations: res.citations,
                  timestamp: new Date().toISOString(),
                  fallback: res.fallback,
                  cited: /\[\d+\]/.test(res.answer),
                };
                return next;
              });
              return;
            } catch {
              // Fallback error handled below
            }
          }
          setMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            if (last && last.role === "assistant") {
              next[next.length - 1] = {
                ...last,
                content: last.content || "I could not reach the local AI engine. Check that it is running, then retry your question from the composer.",
              };
            }
            return next;
          });
          setInput(userMessage);
          toast({
            variant: "destructive",
            title: "Message failed",
            description: "Could not reach the local AI engine. Your question is back in the composer so you can retry.",
          });
        },
      );
    } catch {
      setStreaming(false);
      abortRef.current = null;
      try {
        const res = await chat({ workspace_id: workspace.id, message: userMessage });
        setMessages((prev) => {
          const next = [...prev];
          next[next.length - 1] = {
            role: "assistant",
            content: res.answer,
            citations: res.citations,
            timestamp: new Date().toISOString(),
            fallback: res.fallback,
            cited: /\[\d+\]/.test(res.answer),
          };
          return next;
        });
      } catch {
        setInput(userMessage);
        setMessages((prev) => {
          const next = [...prev];
          next[next.length - 1] = {
            role: "assistant",
            content: "I could not reach the local AI engine. Check that it is running, then retry your question from the composer.",
            timestamp: new Date().toISOString(),
          };
          return next;
        });
      }
    }
  }, [input, workspace.id, sidecarReady]);

  const handleStop = useCallback(() => {
    abortRef.current?.();
    abortRef.current = null;
    setStreaming(false);
  }, []);

  const handleDraft = useCallback(async () => {
    if (!draft.trim()) return;
    setDrafting(true);
    try {
      const res = await chat({
        workspace_id: workspace.id,
        message:
          draftType === "proposal"
            ? `Draft a professional proposal based on the following client context. Include scope, deliverables, timeline, and pricing placeholders:\n\n${draft}`
            : draftType === "report"
            ? `Draft a status report based on the following client context. Include progress, blockers, next steps, and dates:\n\n${draft}`
            : `Draft an invoice based on the following client context. Include line items, rates, totals, and payment terms:\n\n${draft}`,
      });
      setMessages((prev) => [
        ...prev,
        {
          role: "user",
          content: `[Draft ${draftType}] ${draft}`,
          timestamp: new Date().toISOString(),
        },
        {
          role: "assistant",
          content: res.answer,
          citations: res.citations,
          timestamp: new Date().toISOString(),
          fallback: res.fallback,
          cited: /\[\d+\]/.test(res.answer),
        },
      ]);
      setDraft("");
      toast({ variant: "success", title: "Draft ready", description: `${draftType} generated.` });
    } catch {
      toast({
        variant: "destructive",
        title: "Draft failed",
        description: "Could not generate the document.",
      });
    } finally {
      setDrafting(false);
    }
  }, [draft, draftType, workspace.id]);

  // The composer grows with the question, up to a readable ceiling.
  const resizeComposer = () => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = "auto";
    const full = el.scrollHeight;
    el.style.height = `${Math.min(full + 1, 160)}px`;
    // Scroll only once the ceiling is reached — otherwise the webview draws
    // a scrollbar on a box that has nothing to scroll.
    el.style.overflowY = full + 1 > 160 ? "auto" : "hidden";
  };

  useEffect(() => {
    resizeComposer();
  }, [input]);

  const engineState = sidecarError ? "error" : sidecarReady ? "ready" : "starting";
  const chatBlocked = !sidecarReady || !!sidecarError;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--surface-app)] text-[var(--ink)]">
      {/* Header — the workspace's identity, its engine state, its size. */}
      <header className="flex min-h-16 shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[var(--line)] bg-[var(--surface-1)] px-5 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Button
            variant="ghost"
            size="icon"
            onClick={onBack}
            aria-label="Back to workspaces"
            title="Back to workspaces"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
          </Button>
          {/* The brand sits at the root of the trail — clicking it goes home. */}
          <ProjectLogo
            variant="compact"
            size={24}
            onClick={onHome ?? onBack}
            label={onHome ? "Pasta — home" : "Pasta — all workspaces"}
          />
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold tracking-tight text-[var(--ink-strong)]">
              {workspace.name}
            </h1>
            <p
              title={workspace.path || undefined}
              className="truncate font-mono text-xs text-[var(--ink-subtle)]"
            >
              {workspace.path || "No folder linked"}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <span className="hidden text-xs font-medium tabular-nums text-[var(--ink-muted)] sm:inline">
            {indexedCount} {indexedCount === 1 ? "chunk" : "chunks"}
          </span>
          <StatusPill state={engineState} />
          <ThemeToggle />
        </div>
      </header>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Sidebar: indexing + drafting */}
        <aside className="hidden w-80 shrink-0 flex-col overflow-y-auto border-r border-[var(--line)] bg-[var(--surface-2)] p-5 md:flex">
          <section className="space-y-3">
            <h2 className="section-label flex items-center gap-1.5">
              <Folder className="size-3.5" aria-hidden="true" />
              Index client files
            </h2>

            <Field label="Folder path" htmlFor="folder-path">
              <Input
                id="folder-path"
                value={localPath}
                onChange={(e) => {
                  setLocalPath(e.target.value);
                  setManifest(null);
                  setManifestPath("");
                }}
                placeholder="C:/Clients/Acme"
                autoComplete="off"
              />
            </Field>

            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={handleSelectFolder}
                disabled={indexing}
                className="flex-1"
              >
                Choose folder
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleIndex}
                disabled={indexing || !localPath.trim() || Boolean(manifest && manifestPath === localPath && manifest.files.length === 0)}
                className="flex-1"
                loading={indexing}
              >
                {manifest && manifestPath === localPath
                  ? `Index ${manifest.files.length} reviewed file${manifest.files.length === 1 ? "" : "s"}`
                  : "Review files"}
              </Button>
            </div>

            <p className="text-xs text-[var(--ink-muted)]">
              {indexedCount} document chunks indexed
            </p>

            {indexing && (
              <div className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-1)] p-3">
                <p className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-strong)]">
                  <span
                    aria-hidden="true"
                    className="size-2 animate-pulse rounded-full bg-[var(--accent)]"
                  />
                  Indexing {baseName(localPath)}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
                  Indexing can take a few minutes. The app checks up to 500 files and 100 MiB;
                  the count updates when it finishes.
                </p>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-[var(--surface-3)]">
                  <div className="h-full w-1/3 animate-[shimmer_1.6s_linear_infinite] rounded-full bg-[var(--accent)]" />
                </div>
              </div>
            )}

            {manifest && manifest.files.length > 0 && (
              <div className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-1)] p-3">
                <p className="mb-2 text-xs font-semibold text-[var(--ink-strong)]">
                  {manifest.files.length} file{manifest.files.length === 1 ? "" : "s"} will be
                  indexed
                </p>
                <ul className="max-h-32 space-y-1 overflow-y-auto text-xs text-[var(--ink-muted)]">
                  {manifest.files.map((file) => (
                    <li key={file.path} className="truncate" title={file.path}>
                      {file.name}
                    </li>
                  ))}
                </ul>
                {manifest.skipped > 0 && (
                  <p className="mt-2 text-xs text-[var(--ink-subtle)]">
                    {manifest.skipped} files skipped — hidden paths, secret files, and unsupported types.
                  </p>
                )}
                {manifest.truncated && (
                  <p className="mt-2 text-xs font-semibold text-[var(--warning)]">
                    Selection limit reached; additional eligible files were left out.
                  </p>
                )}
              </div>
            )}

            {manifest && manifest.files.length === 0 && (
              <div className="rounded-[var(--radius-sm)] border border-[var(--warning)] bg-[var(--warning-subtle)] p-3" role="status">
                <p className="text-xs font-semibold text-[var(--warning)]">No supported files found</p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">Choose a folder with supported documents. Hidden files, secrets and unsupported formats are skipped.</p>
              </div>
            )}
          </section>

          <section className="mt-7 space-y-3">
            <h2 className="section-label flex items-center gap-1.5">
              <Sparkles className="size-3.5" aria-hidden="true" />
              Draft document
            </h2>

            <Field label="Document type" htmlFor="draft-type">
              <Select
                id="draft-type"
                value={draftType}
                onChange={(e) => setDraftType(e.target.value as typeof draftType)}
              >
                <option value="proposal">Proposal</option>
                <option value="report">Status report</option>
                <option value="invoice">Invoice</option>
              </Select>
            </Field>

            <Field
              label="Client notes"
              htmlFor="draft-notes"
              hint="The draft is written from these notes plus this workspace's indexed files."
            >
              <Textarea
                id="draft-notes"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Paste client notes, email excerpts, or scope…"
                rows={4}
                maxLength={3000}
                className="min-h-[6rem] resize-y"
              />
            </Field>

            <Button
              variant="secondary"
              size="sm"
              onClick={handleDraft}
              disabled={drafting || !draft.trim()}
              className="w-full"
              loading={drafting}
            >
              Draft document
            </Button>
          </section>

          {/* Brand footer — the app's identity, and the promise it keeps. */}
          <div className="mt-auto border-t border-[var(--line)] pt-4">
            <ProjectLogo
              variant="full"
              size={22}
              tagline="Local model endpoint recommended"
            />
            <p className="mt-2 text-xs leading-relaxed text-[var(--ink-muted)]">
              Prompts and retrieved text go to your configured Ollama service. Use a local Ollama
              endpoint to keep client data on this machine.
            </p>
          </div>
        </aside>

        {/* Chat panel */}
        <div className="flex min-w-0 flex-1 flex-col bg-[var(--surface-app)]">
          <p className="sr-only" role="status" aria-live="polite">
            {streaming ? "Assistant is responding." : ""}
          </p>
          <div
            className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-6"
            role="log"
            aria-label="Conversation"
            aria-live="off"
            aria-busy={streaming}
            aria-relevant="additions text"
          >
            {messages.length === 0 && (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
                <span className="flex size-14 items-center justify-center rounded-[var(--radius-lg)] bg-[var(--brand-subtle)] text-[var(--brand)]">
                  {indexedCount > 0 ? (
                    <ClipboardList className="size-6" aria-hidden="true" />
                  ) : (
                    <FolderOpen className="size-6" aria-hidden="true" />
                  )}
                </span>
                <h2 className="text-base font-semibold">
                  {indexedCount > 0
                    ? "Ask about this client's files"
                    : "Index this client's files to begin"}
                </h2>
                <p className="max-w-sm text-sm text-[var(--ink-muted)]">
                  {indexedCount > 0
                    ? "Answers are grounded in the passages retrieved from this workspace, and every source is listed underneath."
                    : "Choose a folder in the sidebar. You will see exactly which files will be indexed before anything is read."}
                </p>
              </div>
            )}

            {messages.map((m, i) => {
              const isUser = m.role === "user";
              const isPending = streaming && !isUser && !m.content;
              const isError = !isUser && m.content.startsWith("I could not reach the local AI engine.");

              return (
                <div
                  key={i}
                  className={`flex animate-[message-in_var(--motion-base)_var(--ease)_both] ${
                    isUser ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    className={`min-w-0 max-w-[85%] rounded-[var(--radius-md)] px-3.5 py-2.5 text-sm leading-relaxed shadow-[var(--shadow-sm)] ${
                      isUser
                        ? "rounded-br-[var(--radius-xs)] bg-[var(--brand)] text-[var(--ink-on-brand)]"
                        : "rounded-bl-[var(--radius-xs)] border border-[var(--line)] bg-[var(--surface-1)] text-[var(--ink)]"
                    }`}
                  >
                    <p className="mb-1 text-[0.6875rem] font-bold uppercase tracking-[0.08em] opacity-80">
                      {isUser ? "You" : "Pasta"}
                    </p>

                    {isPending ? (
                      <ThinkingDots />
                    ) : (
                      <p role={isError ? "alert" : undefined} className={`whitespace-pre-wrap break-words ${isError ? "text-[var(--danger)]" : ""}`}>{m.content}</p>
                    )}

                    <time
                      dateTime={m.timestamp}
                      className={`mt-1 block text-xs ${
                        isUser ? "text-[var(--ink-on-brand)]" : "text-[var(--ink-subtle)]"
                      }`}
                    >
                      {clockOf(m.timestamp)}
                    </time>

                    {m.role === "assistant" && m.fallback && (
                      <span
                        className="mt-2 inline-flex items-center gap-1 rounded-full bg-[var(--warning-subtle)] px-2 py-0.5 text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-[var(--warning)]"
                        title="The local model is unreachable; this answer is an extractive excerpt from your files."
                      >
                        Offline excerpt — model unavailable
                      </span>
                    )}

                    {m.role === "assistant" && m.citations && m.citations.length > 0 && (
                      <Citations citations={m.citations} cited={m.cited} />
                    )}

                    {m.role === "assistant" && (
                      <div className="mt-2 flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const blob = new Blob([m.content], {
                              type: "text/markdown;charset=utf-8",
                            });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement("a");
                            a.href = url;
                            a.download = `${workspace.name
                              .toLowerCase()
                              .replace(/\s+/g, "-")}-draft-${new Date()
                              .toISOString()
                              .slice(0, 10)}.md`;
                            a.click();
                            URL.revokeObjectURL(url);
                            toast({
                              title: "Draft exported",
                              description: "Downloaded as Markdown file",
                            });
                          }}
                          className="flex size-8 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] text-[var(--ink-subtle)] transition-colors hover:bg-[var(--surface-3)] hover:text-[var(--ink-strong)]"
                          aria-label="Export draft as Markdown"
                          title="Export as Markdown"
                        >
                          <Download className="size-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(m.content);
                            toast({ title: "Message copied to clipboard" });
                          }}
                          className="flex size-8 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] text-[var(--ink-subtle)] transition-colors hover:bg-[var(--surface-3)] hover:text-[var(--ink-strong)]"
                          aria-label="Copy message"
                          title="Copy"
                        >
                          <Copy className="size-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          {/* Composer */}
          <div className="shrink-0 border-t border-[var(--line)] bg-[var(--surface-1)] px-5 py-4">
            <div className="mx-auto max-w-3xl">
              {chatBlocked && (
                <p
                  className="mb-2 flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)]"
                  role="status"
                >
                  <span
                    aria-hidden="true"
                    className={`size-1.5 rounded-full ${
                      sidecarError ? "bg-[var(--danger)]" : "bg-[var(--warning)] animate-pulse-slow"
                    }`}
                  />
                  {sidecarError
                    ? "The local engine is unavailable — restart it to ask questions."
                    : "Starting the local engine…"}
                </p>
              )}

              <div className="flex items-end gap-2">
                <Textarea
                  ref={composerRef}
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onInput={resizeComposer}
                  onKeyDown={(e) => {
                    // Don't send mid-IME-composition (CJK input).
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing)
                      handleSend();
                  }}
                  placeholder="Ask about this client…"
                  aria-label="Ask about this client"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={4000}
                  disabled={chatBlocked}
                  className="max-h-40 min-h-[2.75rem] resize-none"
                />

                {streaming ? (
                  <Button
                    variant="secondary"
                    onClick={handleStop}
                    aria-label="Stop generating"
                    title="Stop generating"
                  >
                    <Square className="size-3.5 fill-current" aria-hidden="true" />
                    Stop
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    onClick={handleSend}
                    disabled={!input.trim() || chatBlocked}
                  >
                    <Send className="size-4" aria-hidden="true" />
                    Send
                  </Button>
                )}
              </div>

              <p className="mt-2 text-xs text-[var(--ink-subtle)]">
                Enter to send · Shift+Enter for a new line · 4,000 character limit
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile toolbar for indexing & drafting */}
      <MobileToolbar
        manifest={manifest}
        localPath={localPath}
        onLocalPathChange={(path) => {
          setLocalPath(path);
          setManifest(null);
          setManifestPath("");
        }}
        onSelectFolder={handleSelectFolder}
        onIndex={handleIndex}
        indexing={indexing}
        indexedCount={indexedCount}
        draft={draft}
        onDraftChange={setDraft}
        draftType={draftType}
        onDraftTypeChange={setDraftType}
        onDraft={handleDraft}
        drafting={drafting}
      />
    </div>
  );
}
