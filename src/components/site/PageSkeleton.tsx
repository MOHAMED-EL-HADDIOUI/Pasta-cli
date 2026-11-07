/**
 * What a page shows while its module is still being fetched. It keeps the
 * page's shape — a heading block and a row of cards — so the content does
 * not jump when the real thing arrives.
 */
export function PageSkeleton() {
  return (
    <div role="status" aria-busy="true" className="mx-auto w-full max-w-[1200px] px-6 py-16">
      <span className="sr-only">Loading the page…</span>
      <div className="h-3 w-24 animate-pulse rounded-[var(--radius-xs)] bg-[var(--surface-3)]" />
      <div className="mt-4 h-9 w-2/3 animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-3)]" />
      <div className="mt-4 h-4 w-full max-w-xl animate-pulse rounded-[var(--radius-xs)] bg-[var(--surface-3)]" />
      <div className="mt-12 grid gap-6 md:grid-cols-3">
        {[0, 1, 2].map((slot) => (
          <div
            key={slot}
            className="h-56 animate-pulse rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-1)]"
          />
        ))}
      </div>
    </div>
  );
}
