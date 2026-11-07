import { Link } from "react-router-dom";
import { ArrowRight, FileText, FolderOpen, Quote } from "lucide-react";
import { FEATURES, HOW_IT_WORKS } from "../content/features";
import { GUIDES } from "../content/guides";
import { useWorkspaces } from "../hooks/useWorkspaces";
import { Button } from "../components/ui/Button";
import { CtaBanner } from "../components/site/CtaBanner";
import { FeatureCard } from "../components/site/FeatureCard";
import { GuideCard } from "../components/site/GuideCard";
import { Section } from "../components/site/Section";
import { StepList } from "../components/site/StepList";
import { usePageMeta } from "../components/site/usePageMeta";

const LATEST_GUIDES = GUIDES.slice(0, 3);

export function Home() {
  usePageMeta(
    "Local-first AI workspace",
    "Pasta answers questions from your clients' files using a model that runs on your own machine. Nothing is uploaded, nothing is tracked.",
  );

  const { workspaces } = useWorkspaces();
  const recent = workspaces.slice(0, 3);

  return (
    <>
      {/* ---------------------------------------------------------------
          Hero. One orange action on the whole page — the rest of the
          screen leads to it.
      ----------------------------------------------------------------*/}
      <section className="border-b border-[var(--line)] bg-[var(--surface-1)]">
        <div className="mx-auto grid w-full max-w-[1200px] items-center gap-12 px-6 py-14 lg:grid-cols-[1.05fr_0.95fr] lg:py-20">
          <div>
            <p className="section-label">Local-first AI workspace</p>
            <h1 className="mt-3 text-[2rem] font-bold leading-[1.12] tracking-tight text-[var(--ink-strong)] sm:text-[2.75rem] lg:text-[3.25rem]">
              Answer questions from your client&rsquo;s files — without uploading a thing.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--ink-muted)]">
              Pasta reads a folder on this machine, builds a private index of it, and answers
              questions from what it found — with the source passage attached to every claim. The
              model runs locally, so the corpus never has to leave your disk.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button asChild variant="primary" size="lg">
                <Link to={recent[0] ? `/workspaces/${recent[0].id}` : "/workspaces"}>
                  {recent[0] ? `Continue with ${recent[0].name}` : "Create your first workspace"}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="secondary" size="lg">
                <Link to="/features">See what it does</Link>
              </Button>
            </div>

            <p className="mt-6 text-xs text-[var(--ink-muted)]">
              No uploads &middot; No telemetry &middot; Works with the cable unplugged
            </p>
          </div>

          <div
            className="panel overflow-hidden"
            role="group"
            aria-label="An example of a Pasta answer, with the sources it was drawn from"
          >
            <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] bg-[var(--surface-2)] px-5 py-3">
              <p className="section-label">An example answer</p>
              <p className="text-xs text-[var(--ink-muted)]">Acme Corp</p>
            </div>
            <div className="space-y-4 p-5">
              <p className="text-sm font-semibold text-[var(--ink-strong)]">
                What did we charge for the discovery phase last time?
              </p>
              <p className="text-sm leading-relaxed text-[var(--ink-muted)]">
                The discovery phase was billed as a fixed fee of £4,800, covering two workshops and
                a written findings summary. It was invoiced on 14 November and settled within the
                usual thirty days.
              </p>
              <div>
                <p className="section-label">Sources</p>
                <ul className="mt-2 space-y-1.5">
                  {[
                    "engagement-letter-2025-q4.pdf",
                    "discovery-findings-summary.docx",
                  ].map((file) => (
                    <li key={file} className="flex items-center gap-2 text-xs text-[var(--ink-muted)]">
                      <FileText className="size-3.5 shrink-0 text-[var(--brand)]" aria-hidden="true" />
                      <span className="font-mono">{file}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------
          The reader's own workspaces. On a machine with none yet, this
          is the shortest possible path into the product.
      ----------------------------------------------------------------*/}
      <Section
        eyebrow="Your workspaces"
        title="Where you left off"
        description="Workspaces live on this machine. Open one to ask a question, or start a new one for the client you are working with."
        actions={
          <Button asChild variant="secondary" size="default">
            <Link to="/workspaces">
              <FolderOpen className="size-4" aria-hidden="true" />
              All workspaces
            </Link>
          </Button>
        }
      >
        {recent.length > 0 ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {recent.map((workspace) => (
              <li key={workspace.id}>
                <Link
                  to={`/workspaces/${workspace.id}`}
                  className="panel flex h-full flex-col p-4 transition-[border-color,box-shadow] duration-[var(--motion-base)] ease-[var(--ease)] hover:border-[var(--line-strong)] hover:shadow-[var(--shadow-md)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-app)]"
                >
                  <span className="text-base font-bold text-[var(--ink-strong)]">{workspace.name}</span>
                  <span className="mt-1 truncate font-mono text-xs text-[var(--ink-muted)]">
                    {workspace.path || "No folder chosen yet"}
                  </span>
                  <span className="mt-3 text-xs text-[var(--ink-muted)]">
                    {workspace.indexedCount > 0
                      ? `${workspace.indexedCount} passages indexed`
                      : "Not indexed yet"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="panel flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Quote className="mt-0.5 size-5 shrink-0 text-[var(--brand)]" aria-hidden="true" />
              <div>
                <p className="text-base font-bold text-[var(--ink-strong)]">No workspaces yet</p>
                <p className="mt-1 text-sm leading-relaxed text-[var(--ink-muted)]">
                  Create one, point it at a client folder, and approve the list of files before
                  anything is read.
                </p>
              </div>
            </div>
            <Button asChild variant="secondary" size="default" className="shrink-0">
              <Link to="/workspaces">Create a workspace</Link>
            </Button>
          </div>
        )}
      </Section>

      {/* ---------------------------------------------------------------
          Feature overview
      ----------------------------------------------------------------*/}
      <Section
        eyebrow="Features"
        title="Everything it does, and nothing it does not"
        description="Pasta is deliberately narrow: it reads documents you approve, answers from them, and shows its work. Every claim below is a property of the build, not a promise."
        tone="raised"
        actions={
          <Link
            to="/features"
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] text-sm font-semibold text-[var(--brand)] transition-colors duration-[var(--motion-fast)] hover:text-[var(--brand-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            All features in detail
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        }
      >
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.slice(0, 4).map((feature) => (
            <li key={feature.id} className="h-full">
              <FeatureCard feature={feature} />
            </li>
          ))}
        </ul>
      </Section>

      {/* ---------------------------------------------------------------
          How it works
      ----------------------------------------------------------------*/}
      <Section
        eyebrow="How it works"
        title="Three steps, and you stay in control of all of them"
      >
        <StepList steps={HOW_IT_WORKS} />
      </Section>

      {/* ---------------------------------------------------------------
          Guides
      ----------------------------------------------------------------*/}
      <Section
        eyebrow="Guides"
        title="Read before you index"
        description="Short, practical write-ups on how retrieval works, what to put in a folder, and how to keep client material private."
        tone="raised"
        actions={
          <Link
            to="/guides"
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] text-sm font-semibold text-[var(--brand)] transition-colors duration-[var(--motion-fast)] hover:text-[var(--brand-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            Every guide
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        }
      >
        <ul className="grid gap-5 md:grid-cols-3">
          {LATEST_GUIDES.map((guide) => (
            <li key={guide.slug} className="h-full">
              <GuideCard guide={guide} />
            </li>
          ))}
        </ul>
      </Section>

      {/* ---------------------------------------------------------------
          Close. The hero already spent the page's one orange, so this
          banner steps back to the brand colour.
      ----------------------------------------------------------------*/}
      <Section>
        <CtaBanner
          eyebrow="Next"
          title="Point it at a client folder"
          body="A workspace is one client's material. Create one, choose a folder, and approve the manifest before a single file is read."
          actionLabel="Open your workspaces"
          actionTo="/workspaces"
          tone="brand"
        />
      </Section>
    </>
  );
}
