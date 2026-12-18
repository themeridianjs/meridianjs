/**
 * A time log's day: "YYYY-MM-DD" (a longer ISO string is cut to its date) stored at 12:00 UTC, so it
 * stays the same calendar day in any org time zone. undefined → not given; null → invalid.
 */
export function parseLogDate(value: unknown): Date | null | undefined {
  if (value === undefined || value === null || value === "") return undefined
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null
  const d = new Date(`${value.slice(0, 10)}T12:00:00Z`)
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value.slice(0, 10) ? null : d
}
