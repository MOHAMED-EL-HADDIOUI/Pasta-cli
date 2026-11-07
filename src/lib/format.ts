const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

/**
 * "14 September 2026" — unambiguous, and the same in every locale the app
 * ships to. The guides and the policies both date themselves, and a date
 * a reader has to interpret is a date they cannot trust.
 */
export function formatDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return DATE_FORMAT.format(parsed);
}
