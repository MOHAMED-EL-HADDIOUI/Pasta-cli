import { useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, Check, Copy, HelpCircle, Mail } from "lucide-react";
import { SUPPORT_EMAIL } from "../content/contact";
import { ContactForm } from "../components/site/ContactForm";
import { PageHeader } from "../components/site/PageHeader";
import { Section } from "../components/site/Section";
import { usePageMeta } from "../components/site/usePageMeta";

export function Support() {
  usePageMeta(
    "Support",
    "Get help with Pasta: write to us, read the guides, or check the FAQ first.",
  );

  const [copied, setCopied] = useState(false);

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Support"
        title="Tell us what is happening"
        lead="Most questions are answered in the FAQ and the guides. When they are not, describe what you were trying to do and what happened instead — that is nearly always enough for us to help."
      />

      <Section>
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <ContactForm />

          <aside className="space-y-4" aria-label="Other ways to get help">
            <div className="panel p-5">
              <span className="flex size-9 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--brand-subtle)] text-[var(--brand)]">
                <Mail className="size-4" aria-hidden="true" />
              </span>
              <h2 className="mt-3 text-base font-bold text-[var(--ink-strong)]">Email us</h2>
              <p className="mt-1 text-sm leading-relaxed text-[var(--ink-muted)]">
                A person reads every message. Copy the address into your own mail client.
              </p>
              <p className="mt-3 flex items-center gap-2 font-mono text-sm text-[var(--ink-strong)]">
                <span className="break-all">{SUPPORT_EMAIL}</span>
              </p>
              <button
                type="button"
                onClick={copyAddress}
                className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] text-sm font-semibold text-[var(--brand)] transition-colors duration-[var(--motion-fast)] hover:text-[var(--brand-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              >
                {copied ? (
                  <Check className="size-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="size-3.5" aria-hidden="true" />
                )}
                {copied ? "Copied" : "Copy the address"}
              </button>
            </div>

            <div className="panel p-5">
              <span className="flex size-9 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--brand-subtle)] text-[var(--brand)]">
                <BookOpen className="size-4" aria-hidden="true" />
              </span>
              <h2 className="mt-3 text-base font-bold text-[var(--ink-strong)]">The guides</h2>
              <p className="mt-1 text-sm leading-relaxed text-[var(--ink-muted)]">
                How retrieval behaves, what to index, and how to keep client material private.
              </p>
              <Link
                to="/guides"
                className="mt-3 inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] text-sm font-semibold text-[var(--brand)] transition-colors duration-[var(--motion-fast)] hover:text-[var(--brand-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              >
                Read the guides
              </Link>
            </div>

            <div className="panel p-5">
              <span className="flex size-9 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--brand-subtle)] text-[var(--brand)]">
                <HelpCircle className="size-4" aria-hidden="true" />
              </span>
              <h2 className="mt-3 text-base font-bold text-[var(--ink-strong)]">The FAQ</h2>
              <p className="mt-1 text-sm leading-relaxed text-[var(--ink-muted)]">
                Short answers to the questions that come up most often.
              </p>
              <Link
                to="/faq"
                className="mt-3 inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] text-sm font-semibold text-[var(--brand)] transition-colors duration-[var(--motion-fast)] hover:text-[var(--brand-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              >
                Open the FAQ
              </Link>
            </div>

            <div className="rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-2)] p-5">
              <h2 className="text-sm font-bold text-[var(--ink-strong)]">Before you write</h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--ink-muted)]">
                If something is failing at runtime, the sidecar log on this machine has the detail.
                It lives in <span className="font-mono text-[0.8125rem]">~/.pasta/logs/sidecar.log</span>{" "}
                and it is worth attaching the relevant lines.
              </p>
            </div>
          </aside>
        </div>
      </Section>
    </>
  );
}
