import { useEffect, useRef, useState } from "react";
import { Folder, MessageSquare, Sparkles, X } from "lucide-react";
import { Button } from "./ui/Button";
import { Input } from "./ui/Input";
import { Textarea } from "./ui/Textarea";
import { Select } from "./ui/Select";
import { Field } from "./ui/Field";
import type { Manifest } from "../lib/api";

interface MobileToolbarProps {
  manifest: Manifest | null;
  localPath: string;
  onLocalPathChange: (val: string) => void;
  onSelectFolder: () => void;
  onIndex: () => void;
  indexing: boolean;
  indexedCount: number;
  draft: string;
  onDraftChange: (val: string) => void;
  draftType: "proposal" | "report" | "invoice";
  onDraftTypeChange: (val: "proposal" | "report" | "invoice") => void;
  onDraft: () => void;
  drafting: boolean;
}

type Tab = "chat" | "index" | "draft";

export function MobileToolbar({
  manifest,
  localPath,
  onLocalPathChange,
  onSelectFolder,
  onIndex,
  indexing,
  indexedCount,
  draft,
  onDraftChange,
  draftType,
  onDraftTypeChange,
  onDraft,
  drafting,
}: MobileToolbarProps) {
  const [activeTab, setActiveTab] = useState<Tab>("chat");
  const sheetOpen = activeTab !== "chat";
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  const close = () => setActiveTab("chat");

  useEffect(() => {
    if (!sheetOpen) return;
    openerRef.current = document.activeElement as HTMLElement | null;
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      openerRef.current?.focus();
    };
  }, [sheetOpen]);

  return (
    <>
      {/* Bottom sheet — the two desktop-sidebar tasks, for a small screen. */}
      {sheetOpen && (
        <div
          className="fixed inset-0 z-40 flex flex-col justify-end bg-black/45 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={activeTab === "index" ? "Index client files" : "Draft document"}
          ref={dialogRef}
          onKeyDown={(event) => {
            if (event.key !== "Tab") return;
            const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
              'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled])',
            );
            if (!focusable?.length) return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault();
              last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first.focus();
            }
          }}
        >
          <div
            aria-hidden="true"
            onClick={close}
            className="flex-1 cursor-default"
          />
          <div className="max-h-[80vh] overflow-y-auto rounded-t-[var(--radius-lg)] border-t border-[var(--line)] bg-[var(--surface-1)] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[var(--shadow-lg)] animate-[sheet-up_var(--motion-base)_var(--ease)_both]">
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[var(--line-strong)]" aria-hidden="true" />

            <div className="mb-4 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold">
                {activeTab === "index" ? (
                  <>
                    <Folder className="size-4 text-[var(--brand)]" aria-hidden="true" />
                    Index Client Files
                  </>
                ) : (
                  <>
                    <Sparkles className="size-4 text-[var(--accent)]" aria-hidden="true" />
                    Draft Document
                  </>
                )}
              </h3>
              <Button
                ref={closeButtonRef}
                variant="ghost"
                size="iconSm"
                onClick={close}
                aria-label="Close drawer"
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </div>

            {activeTab === "index" && (
              <div className="space-y-4">
                <Field label="Folder path" htmlFor="m-folder-path">
                  <Input
                    id="m-folder-path"
                    value={localPath}
                    onChange={(e) => onLocalPathChange(e.target.value)}
                    placeholder="C:/Clients/Acme"
                    autoComplete="off"
                  />
                </Field>

                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={onSelectFolder}
                    disabled={indexing}
                    className="flex-1"
                  >
                    Choose folder
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={onIndex}
                    disabled={indexing || !localPath.trim()}
                    className="flex-1"
                    loading={indexing}
                  >
                    Index folder
                  </Button>
                </div>

                {manifest && (
                  <div className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-2)] p-3">
                    <p className="text-xs font-semibold text-[var(--ink-strong)]">
                      Review {manifest.files.length} files before indexing
                    </p>
                    <ul className="mt-2 max-h-28 space-y-1 overflow-y-auto text-xs text-[var(--ink-muted)]">
                      {manifest.files.map((file) => (
                        <li key={file.path} className="truncate" title={file.path}>
                          {file.name}
                        </li>
                      ))}
                    </ul>
                    {manifest.skipped > 0 && (
                      <p className="mt-2 text-xs text-[var(--ink-muted)]">
                        {manifest.skipped} files skipped for safety or unsupported types.
                      </p>
                    )}
                    {manifest.truncated && (
                      <p className="mt-2 text-xs font-semibold text-[var(--warning)]">
                        The file or size limit was reached; additional files are omitted.
                      </p>
                    )}
                  </div>
                )}
                <p className="text-xs text-[var(--ink-muted)]">
                  {indexedCount} document chunks currently indexed
                </p>
              </div>
            )}

            {activeTab === "draft" && (
              <div className="space-y-4">
                <Field label="Document type" htmlFor="m-draft-type">
                  <Select
                    id="m-draft-type"
                    value={draftType}
                    onChange={(e) => onDraftTypeChange(e.target.value as typeof draftType)}
                  >
                    <option value="proposal">Proposal</option>
                    <option value="report">Status report</option>
                    <option value="invoice">Invoice</option>
                  </Select>
                </Field>

                <Field label="Client notes" htmlFor="m-draft-notes">
                  <Textarea
                    id="m-draft-notes"
                    value={draft}
                    onChange={(e) => onDraftChange(e.target.value)}
                    placeholder="Paste client notes, email excerpts, or scope…"
                    rows={4}
                    maxLength={3000}
                    className="min-h-[6rem] resize-y"
                  />
                </Field>

                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    onDraft();
                    close();
                  }}
                  disabled={drafting || !draft.trim()}
                  className="w-full"
                  loading={drafting}
                >
                  Draft document
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Persistent bottom bar */}
      <nav
        aria-label="Workspace sections"
        className="flex shrink-0 items-stretch justify-around border-t border-[var(--line)] bg-[var(--surface-1)] px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] md:hidden"
      >
        {(
          [
            { id: "chat", label: "Chat", Icon: MessageSquare },
            { id: "index", label: "Index", Icon: Folder },
            { id: "draft", label: "Draft", Icon: Sparkles },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(active ? "chat" : id)}
              aria-current={active ? "page" : undefined}
              className={`relative flex min-h-[3rem] flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-[var(--radius-sm)] px-3 text-xs font-semibold transition-colors duration-[var(--motion-fast)] ease-[var(--ease)] ${
                active
                  ? "text-[var(--brand)]"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink-strong)]"
              }`}
            >
              <Icon className="size-4" aria-hidden="true" />
              <span>{label}</span>
              {id === "index" && indexedCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute right-1/2 top-1 size-1.5 translate-x-4 rounded-full bg-[var(--success)]"
                />
              )}
            </button>
          );
        })}
      </nav>
    </>
  );
}
