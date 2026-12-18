export interface ZohoDay {
  email: string
  date: string // YYYY-MM-DD
  firstIn: string
  lastOut: string
  status: string
}

export interface AttendancePatch {
  status: "present" | "leave" | "half_day_leave"
  check_in_at: Date | null
  check_out_at: Date | null
  note: string | null
}

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "")

/** Flattens getUserReport `result` entries ([{ employeeDetails, attendanceDetails }]) into one entry per person per day. */
export function mapReport(result: unknown[]): ZohoDay[] {
  const out: ZohoDay[] = []
  for (const emp of result as any[]) {
    const email = text(emp?.employeeDetails?.["mail id"]).toLowerCase()
    if (!email || !emp?.attendanceDetails || typeof emp.attendanceDetails !== "object") continue
    for (const [date, d] of Object.entries(emp.attendanceDetails as Record<string, any>)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue
      out.push({ email, date, firstIn: text(d?.FirstIn), lastOut: text(d?.LastOut), status: text(d?.Status) })
    }
  }
  return out
}

/** "09:05", "9:05:30", "09:05 PM" or "03-Apr-2023 09:05:00" → minutes since midnight; null when there is no time. */
export function parseClock(s: string): number | null {
  const m = s.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?\s*$/i)
  if (!m) return null
  let h = Number(m[1])
  const min = Number(m[2])
  const ampm = m[3]?.toUpperCase()
  if (ampm === "PM" && h < 12) h += 12
  if (ampm === "AM" && h === 12) h = 0
  if (h > 23 || min > 59) return null
  return h * 60 + min
}

/** Wall-clock `minutes` on `date` in time zone `tz` → the UTC instant. */
export function zonedTime(date: string, minutes: number, tz: string): Date {
  const [y, mo, d] = date.split("-").map(Number)
  const guess = Date.UTC(y, mo - 1, d, Math.floor(minutes / 60), minutes % 60)
  const offsetAt = (ms: number) => {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", {
        timeZone: tz, hourCycle: "h23",
        year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
      }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]),
    )
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - ms
  }
  // Second pass corrects the rare case where the guess sits on the other side of a DST change.
  const first = guess - offsetAt(guess)
  return new Date(guess - offsetAt(first))
}

/** What to store for a Zoho day; null means "Zoho has nothing for this day", so leave Meridian's row alone. */
export function toAttendancePatch(day: ZohoDay, tz: string): AttendancePatch | null {
  const status = day.status.toLowerCase()
  const inMin = parseClock(day.firstIn)
  const outMin = parseClock(day.lastOut)
  const checkIn = inMin === null ? null : zonedTime(day.date, inMin, tz)
  const checkOut = checkIn && outMin !== null && outMin > inMin! ? zonedTime(day.date, outMin, tz) : null

  if (status.includes("leave")) {
    const half = status.includes("half")
    return {
      status: half ? "half_day_leave" : "leave",
      check_in_at: half ? checkIn : null,
      check_out_at: half ? checkOut : null,
      note: day.status,
    }
  }
  if (!checkIn) return null
  return { status: "present", check_in_at: checkIn, check_out_at: checkOut, note: null }
}
