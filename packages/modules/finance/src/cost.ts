/** Pure cost maths. Dates are compared as "YYYY-MM-DD" strings. */

export type DayKey = "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat"
export type WorkingDays = Partial<Record<DayKey, boolean>>

export interface Holiday {
  date: string | Date
  recurring?: boolean | null
}

export interface CostCalendar {
  working_days: WorkingDays | null
  hours_per_day?: number | null
  working_days_mode?: "calendar" | "fixed" | null
  fixed_working_days?: number | null
  holidays: Holiday[]
}

export interface SalaryRow {
  monthly_salary: number
  effective_from: string | Date
}

const DAY_KEYS: DayKey[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]
const DEFAULT_DAYS: WorkingDays = { mon: true, tue: true, wed: true, thu: true, fri: true }

/** "YYYY-MM-DD" for a date string or a Date (Dates from date columns are local midnight). */
export function toYmd(d: string | Date): string {
  if (typeof d === "string") return d.slice(0, 10)
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const dd = String(d.getDate()).padStart(2, "0")
  return `${d.getFullYear()}-${mm}-${dd}`
}

/** Working days in a month (month is 1–12): enabled weekdays minus holidays that fall on them. */
export function workingDaysInMonth(year: number, month: number, workingDays: WorkingDays | null, holidays: Holiday[]): number {
  const days = workingDays ?? DEFAULT_DAYS
  const mm = String(month).padStart(2, "0")
  const off = new Set<string>()
  for (const h of holidays) {
    const ymd = toYmd(h.date)
    if (h.recurring) {
      if (ymd.slice(5, 7) === mm) off.add(ymd.slice(8, 10))
    } else if (ymd.slice(0, 7) === `${year}-${mm}`) {
      off.add(ymd.slice(8, 10))
    }
  }
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
  let count = 0
  for (let day = 1; day <= last; day++) {
    const key = DAY_KEYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()]
    if (days[key] && !off.has(String(day).padStart(2, "0"))) count++
  }
  return count
}

/** Working days used for costing a month: fixed number or the calendar. */
export function costDaysInMonth(cal: CostCalendar, year: number, month: number): number {
  if (cal.working_days_mode === "fixed" && cal.fixed_working_days) return cal.fixed_working_days
  return workingDaysInMonth(year, month, cal.working_days, cal.holidays)
}

/** Monthly salary ÷ (working days × hours per day), 2 decimals; 0 when there are no working hours. */
export function hourlyCost(monthlySalary: number, workingDays: number, hoursPerDay: number): number {
  const hours = workingDays * hoursPerDay
  if (!(hours > 0)) return 0
  return Math.round((monthlySalary / hours) * 100) / 100
}

/** The salary row in effect on a date (latest effective_from <= date), or null. */
export function salaryOn<T extends SalaryRow>(history: T[], date: string): T | null {
  let best: T | null = null
  for (const row of history) {
    const from = toYmd(row.effective_from)
    if (from <= date && (!best || from > toYmd(best.effective_from))) best = row
  }
  return best
}

/** Hourly cost of a person on a date, from their salary history and the calendar. */
export function hourlyCostOn(history: SalaryRow[], cal: CostCalendar, date: string): number {
  const row = salaryOn(history, date)
  if (!row) return 0
  const [y, m] = date.split("-").map(Number)
  return hourlyCost(row.monthly_salary, costDaysInMonth(cal, y, m), cal.hours_per_day ?? 8)
}

/** Cost of time logs: Σ hours × the hourly cost on each log's date. */
export function costOfLogs(
  logs: { minutes: number; logged_date: string | Date }[],
  history: SalaryRow[],
  cal: CostCalendar,
): number {
  const daysCache = new Map<string, number>()
  let total = 0
  for (const log of logs) {
    const date = toYmd(log.logged_date)
    const row = salaryOn(history, date)
    if (!row) continue
    const ym = date.slice(0, 7)
    let days = daysCache.get(ym)
    if (days === undefined) {
      const [y, m] = ym.split("-").map(Number)
      days = costDaysInMonth(cal, y, m)
      daysCache.set(ym, days)
    }
    const hours = days * (cal.hours_per_day ?? 8)
    if (hours > 0) total += (log.minutes / 60) * (row.monthly_salary / hours)
  }
  return Math.round(total * 100) / 100
}
