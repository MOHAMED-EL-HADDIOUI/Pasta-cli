import { useMemo, useState } from "react";
import { Briefcase, Plus, Search, X } from "lucide-react";
import { Button } from "./ui/Button";
import { Input } from "./ui/Input";
import { Field } from "./ui/Field";
import { WorkspaceCard } from "./WorkspaceCard";
import { useWorkspaces } from "../hooks/useWorkspaces";
import { toast } from "../hooks/useToast";
import { Workspace } from "../types";
import { WORKSPACE_LIBRARY_COPY } from "../content/workspaces";

interface WorkspaceListProps {
  onOpen: (workspace: Workspace) => void;
}

/** A small number-and-label pair — the page's at-a-glance state. */
function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <span className="text-lg font-bold tabular-nums text-[var(--ink-strong)]">{value}</span>
      <span className="text-xs font-medium text-[var(--ink-muted)]">{label}</span>
    </div>
  );
}

export function WorkspaceList({ onOpen }: WorkspaceListProps) {
  const {
    workspaces,
    createWorkspace,
    deleteWorkspace,
    isCreating,
    setIsCreating,
    newWorkspaceName,
    setNewWorkspaceName,
  } = useWorkspaces();
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return workspaces;
    return workspaces.filter((w) => w.name.toLowerCase().includes(needle));
  }, [workspaces, query]);

  const indexedCount = workspaces.filter((w) => w.indexedCount > 0).length;
  const totalChunks = workspaces.reduce((sum, w) => sum + w.indexedCount, 0);

  const startCreating = () => {
    setNewWorkspaceName("");
    // The field carries the autofocus, so the caret lands there as the
    // panel opens.
    setIsCreating(true);
  };

  return (
    <div className="mx-auto w-full max-w-[1200px] px-6 py-8">
      <div className="relative overflow-hidden rounded-[var(--radius-lg)] border border-[var(--line)] bg-[var(--surface-1)] p-5 shadow-[var(--shadow-xs)] sm:p-7">
        <div className="pointer-events-none absolute -right-8 -top-12 size-48 rounded-full border-[24px] border-[var(--brand-subtle)] opacity-70" aria-hidden="true" />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="section-label flex items-center gap-2 before:h-px before:w-6 before:bg-[var(--brand)] before:content-['']">{WORKSPACE_LIBRARY_COPY.eyebrow}</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-[var(--ink-strong)]">{WORKSPACE_LIBRARY_COPY.title}</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--ink-muted)]">
            {WORKSPACE_LIBRARY_COPY.description}
          </p>
          <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-[var(--success-subtle)] px-3 py-1 text-xs font-semibold text-[var(--success)]"><span className="size-1.5 rounded-full bg-[var(--success)]" aria-hidden="true" />{WORKSPACE_LIBRARY_COPY.localStatus}</p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          {workspaces.length > 0 && (
            <div className="relative min-w-0 flex-1 sm:flex-none">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--ink-subtle)]"
              />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search clients"
                aria-label="Search workspaces by name"
                className="h-10 w-full pl-9 pr-8 sm:w-56"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-[var(--radius-xs)] text-[var(--ink-subtle)] transition-colors hover:bg-[var(--surface-3)] hover:text-[var(--ink-strong)] cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          )}
          <Button onClick={startCreating}>
            <Plus className="size-4" aria-hidden="true" />
            New workspace
          </Button>
        </div>
        </div>
      </div>

      {workspaces.length > 0 && (
        <div className="mt-5 flex flex-wrap items-center gap-x-8 gap-y-2 border-y border-[var(--line)] py-3">
          <Stat value={workspaces.length} label={workspaces.length === 1 ? "workspace" : "workspaces"} />
          <Stat value={indexedCount} label="indexed" />
          <Stat value={totalChunks} label="chunks indexed" />
          {query && (
            <span className="text-xs text-[var(--ink-muted)]">
              showing {filtered.length} of {workspaces.length}
            </span>
          )}
        </div>
      )}

      {isCreating && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createWorkspace(newWorkspaceName);
          }}
          className="panel mt-6 flex max-w-2xl flex-wrap items-end gap-3 p-4"
        >
          <Field
            label="Workspace name"
            htmlFor="workspace-name"
            hint="You can point it at a folder of client files next."
            className="min-w-[16rem] flex-1"
          >
            <Input
              id="workspace-name"
              value={newWorkspaceName}
              onChange={(e) => setNewWorkspaceName(e.target.value)}
              placeholder="e.g. Acme Corp"
              autoComplete="off"
              autoFocus
            />
          </Field>
          <div className="flex items-center gap-2">
            <Button type="submit" size="sm" disabled={!newWorkspaceName.trim()}>
              Create workspace
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setIsCreating(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      {workspaces.length === 0 ? (
        <div className="panel mx-auto mt-8 flex max-w-xl flex-col items-center gap-4 px-6 py-16 text-center">
          <span className="flex size-14 items-center justify-center rounded-[var(--radius-lg)] bg-[var(--brand-subtle)] text-[var(--brand)]">
            <Briefcase className="size-6" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold">No workspaces yet</h2>
            <p className="mt-1 max-w-sm text-sm text-[var(--ink-muted)]">
              Create a workspace for a client, then index their files and ask
              questions about them — everything stays on this machine.
            </p>
          </div>
          {/* The page head already carries the page's one orange, so the
              empty state repeats the action without repeating the accent. */}
          <Button variant="secondary" onClick={startCreating}>
            <Plus className="size-4" aria-hidden="true" />
            Create your first workspace
          </Button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="panel mx-auto mt-8 flex max-w-xl flex-col items-center gap-3 px-6 py-14 text-center">
          <Search className="size-6 text-[var(--ink-subtle)]" aria-hidden="true" />
          <p className="text-sm text-[var(--ink-muted)]">
            No client matches <span className="font-semibold text-[var(--ink-strong)]">{query}</span>.
          </p>
          <Button size="sm" variant="secondary" onClick={() => setQuery("")}>
            Clear search
          </Button>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((w) => (
            <WorkspaceCard
              key={w.id}
              workspace={w}
              onOpen={() => onOpen(w)}
              onDelete={async () => {
                try {
                  await deleteWorkspace(w.id);
                  toast({ title: "Workspace and local data deleted" });
                } catch (err) {
                  toast({
                    variant: "destructive",
                    title: "Could not delete workspace",
                    description:
                      err instanceof Error ? err.message : "Local data was kept. Try again.",
                  });
                }
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
