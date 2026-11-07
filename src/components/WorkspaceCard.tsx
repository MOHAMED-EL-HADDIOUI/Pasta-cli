import { useState } from "react";
import { Button } from "./ui/Button";
import { Check, FolderOpen, Trash2, X } from "lucide-react";
import { Workspace } from "../types";

interface WorkspaceCardProps {
  workspace: Workspace;
  onOpen: () => void;
  onDelete?: () => void;
}

/** Up to two letters from the name — a stable visual anchor for the card. */
function monogram(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export function WorkspaceCard({ workspace, onOpen, onDelete }: WorkspaceCardProps) {
  const [confirming, setConfirming] = useState(false);
  const isIndexed = workspace.indexedCount > 0;

  return (
    <article className="panel group relative flex flex-col p-4 transition-[border-color,box-shadow] duration-[var(--motion-fast)] ease-[var(--ease)] hover:border-[var(--line-strong)] hover:shadow-[var(--shadow-md)]">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--brand-subtle)] text-xs font-bold text-[var(--brand)]"
        >
          {monogram(workspace.name)}
        </span>

        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold text-[var(--ink-strong)]">
            {/* The title is the card's real control — a native button, so it
                is focusable and Enter-activated without any extra key
                handling, and the stretched ::after makes the whole card a
                click target without nesting buttons inside a button. */}
            <button
              type="button"
              onClick={onOpen}
              className="cursor-pointer text-left after:absolute after:inset-0 after:rounded-[var(--radius-md)] after:content-[''] hover:text-[var(--brand)]"
            >
              {workspace.name}
            </button>
          </h3>
          <p
            title={workspace.path || undefined}
            className="mt-0.5 flex items-center gap-1 truncate text-xs text-[var(--ink-subtle)]"
          >
            {workspace.path ? (
              <>
                <FolderOpen className="size-3 shrink-0" aria-hidden="true" />
                <span className="truncate font-mono">{workspace.path}</span>
              </>
            ) : (
              <span>No folder linked</span>
            )}
          </p>
        </div>

        {onDelete && (
          <div className="relative z-10 shrink-0">
            {confirming ? (
              <div className="flex items-center gap-1">
                <Button
                  variant="danger"
                  size="icon"
                  aria-label={`Confirm delete ${workspace.name}`}
                  onClick={() => {
                    setConfirming(false);
                    onDelete();
                  }}
                >
                  <Check className="size-4" aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Cancel delete"
                  onClick={() => setConfirming(false)}
                >
                  <X className="size-4" aria-hidden="true" />
                </Button>
              </div>
            ) : (
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Delete ${workspace.name}`}
                onClick={() => setConfirming(true)}
                className="text-[var(--ink-subtle)] hover:text-[var(--danger)]"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center gap-2">
        {isIndexed ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--success-subtle)] px-2 py-0.5 text-xs font-medium text-[var(--success)]">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-[var(--success)]" />
            Indexed &amp; ready
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-3)] px-2 py-0.5 text-xs font-medium text-[var(--ink-muted)]">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-[var(--ink-subtle)]" />
            Not indexed yet
          </span>
        )}
        {/* indexedCount is the number of indexed *chunks*, not documents —
            saying "docs" overstated it. */}
        <span className="ml-auto text-xs font-medium tabular-nums text-[var(--ink-muted)]">
          {workspace.indexedCount} {workspace.indexedCount === 1 ? "chunk" : "chunks"}
        </span>
      </div>

      <footer className="mt-3 border-t border-[var(--line)] pt-3">
        <Button variant="secondary" size="sm" className="relative z-10 w-full" onClick={onOpen}>
          Open workspace
        </Button>
      </footer>
    </article>
  );
}
