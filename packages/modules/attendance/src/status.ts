/** Pure attendance helpers. Dates are "YYYY-MM-DD" strings. */

export type DisplayStatus = "on_leave" | "half_day_leave" | "checked_in" | "checked_out" | "yet_to_check_in" | "not_recorded" | "off_day"

export interface AttendanceDay {
  status: "present" | "leave" | "half_day_leave"
  check_in_at?: string | Date | null
  check_out_at?: string | Date | null
}

const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const
const DEFAULT_DAYS: Record<string, boolean> = { mon: true, tue: true, wed: true, thu: true, fri: true }

/** Today's date in a timezone (IANA name); server-local when none or invalid. */
export function todayIn(timezone?: string | null, now: Date = new Date()): string {
  if (timezone) {
    try {
      return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now)
    } catch { /* invalid timezone: fall through */ }
  }
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const dd = String(now.getDate()).padStart(2, "0")
  return `${now.getFullYear()}-${mm}-${dd}`
}

/** True when the date is an enabled weekday and not a holiday (recurring holidays match month-day). */
export function isWorkingDay(
  date: string,
  workingDays: Record<string, boolean> | null,
  holidays: { date: string | Date; recurring?: boolean | null }[],
): boolean {
  const [y, m, d] = date.split("-").map(Number)
  const key = DAY_KEYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
  if (!(workingDays ?? DEFAULT_DAYS)[key]) return false
  return !holidays.some((h) => {
    const hd = typeof h.date === "string" ? h.date.slice(0, 10) : localYmd(h.date)
    return h.recurring ? hd.slice(5) === date.slice(5) : hd === date
  })
}

function localYmd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

/**
 * What to show for a person's day. Leave wins over the calendar; an off day with a check-in still shows the check-in.
 * `past` marks a day before today: an empty working day is then "not recorded" rather than "yet to check in".
 */
export function displayStatus(day: AttendanceDay | null, workingDay: boolean, past = false): DisplayStatus {
  if (day?.status === "leave") return "on_leave"
  if (day?.status === "half_day_leave" && !day.check_in_at) return "half_day_leave"
  if (day?.check_out_at) return "checked_out"
  if (day?.check_in_at) return "checked_in"
  if (!workingDay) return "off_day"
  return past ? "not_recorded" : "yet_to_check_in"
}
