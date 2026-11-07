import { useState } from "react";
import { ChevronDown } from "lucide-react";

export interface AccordionEntry {
  id: string;
  question: string;
  answer: string;
}

/**
 * A single-open disclosure list. The button owns `aria-expanded` and the
 * panel is labelled by it, so a screen reader announces the question with
 * the answer.
 */
export function Accordion({ items, className = "" }: { items: AccordionEntry[]; className?: string }) {
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div
      className={`divide-y divide-[var(--line)] overflow-hidden rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-1)] ${className}`}
    >
      {items.map((item) => {
        const expanded = openId === item.id;
        return (
          <div key={item.id}>
            <h3>
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={`accordion-panel-${item.id}`}
                id={`accordion-trigger-${item.id}`}
                onClick={() => setOpenId(expanded ? null : item.id)}
                className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-[var(--ink-strong)] transition-colors duration-[var(--motion-fast)] hover:bg-[var(--surface-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ring)]"
              >
                <span>{item.question}</span>
                <ChevronDown
                  className={`size-4 shrink-0 text-[var(--ink-muted)] transition-transform duration-[var(--motion-base)] ease-[var(--ease)] ${
                    expanded ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>
            </h3>
            <div
              id={`accordion-panel-${item.id}`}
              role="region"
              aria-labelledby={`accordion-trigger-${item.id}`}
              hidden={!expanded}
            >
              <p className="px-5 pb-5 text-sm leading-relaxed text-[var(--ink-muted)]">{item.answer}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
