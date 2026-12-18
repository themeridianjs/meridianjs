/** Pure week maths for resource planning. Dates are "YYYY-MM-DD"; weeks start on Monday. */

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export function mondayOf(date: string): string {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay() // 0 = Sunday
  return addDays(date, dow === 0 ? -6 : 1 - dow)
}

/** Monday of every week touching [from, to]. */
export function weekStarts(from: string, to: string): string[] {
  const weeks: string[] = []
  for (let w = mondayOf(from); w <= to; w = addDays(w, 7)) weeks.push(w)
  return weeks
}

export const weekDates = (weekStart: string): string[] => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))

/**
 * Hours a person can work in a week: working days × hours per day, minus leave
 * (`leave` maps a date to the fraction of the day off: 1 or 0.5).
 */
export function weekCapacity(
  weekStart: string,
  isWorking: (date: string) => boolean,
  hoursPerDay: number,
  leave: Map<string, number> = new Map(),
): number {
  let days = 0
  for (const d of weekDates(weekStart)) if (isWorking(d)) days += 1 - Math.min(1, leave.get(d) ?? 0)
  return days * hoursPerDay
}

/**
 * Hours an allocation books in a week. A week only partly inside the allocation
 * gets its share by working days, so a Wednesday start books 3/5 of the hours.
 */
export function allocatedHours(
  alloc: { start_date: string; end_date: string; hours_per_week: number },
  weekStart: string,
  isWorking: (date: string) => boolean,
): number {
  const working = weekDates(weekStart).filter(isWorking)
  if (!working.length) return 0
  const inside = working.filter((d) => d >= alloc.start_date && d <= alloc.end_date).length
  return Math.round(((alloc.hours_per_week * inside) / working.length) * 100) / 100
}
