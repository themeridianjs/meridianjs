import type { MeridianContainer } from "@meridianjs/types"
import { fetchAttendance, type ZohoPeopleOptions } from "./zoho.js"
import { mapReport, toAttendancePatch } from "./map.js"

export interface SyncSummary {
  from: string
  to: string
  fetched: number
  matched: number
  written: number
  skipped: number
  unmatched: { count: number; emails: string[] }
  sample?: unknown
}

/** "YYYY-MM-DD" of `now` shifted by `days`, in `tz`. */
export function dateIn(tz: string, days = 0, now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(now.getTime() + days * 86_400_000))
}

export async function syncAttendance(
  container: MeridianContainer,
  opts: ZohoPeopleOptions,
  from: string,
  to: string,
  { dryRun = false } = {},
): Promise<SyncSummary> {
  const result = await fetchAttendance(opts, from, to)
  const days = mapReport(result)

  const users = (await (container.resolve("userModuleService") as any).listUsers({ is_active: true })) as any[]
  const byEmail = new Map(users.map((u) => [String(u.email).toLowerCase(), u.id as string]))
  const attendance = container.resolve("attendanceModuleService") as any

  const unmatched = new Set<string>()
  let matched = 0, written = 0, skipped = 0
  for (const day of days) {
    const userId = byEmail.get(day.email)
    if (!userId) { unmatched.add(day.email); continue }
    matched += 1
    const patch = toAttendancePatch(day, opts.timezone)
    if (!patch) {
      // Zoho has nothing now; if we stored leave from Zoho earlier, it was cancelled there — clear it
      const prev = await attendance.getDay(userId, day.date)
      if (prev?.updated_by === "zoho" && String(prev.status).includes("leave")) {
        if (!dryRun) await attendance.clearDay(userId, day.date)
        written += 1
      } else skipped += 1
      continue
    }
    if (!dryRun) await attendance.upsertDay(userId, day.date, { ...patch, updated_by: "zoho" })
    written += 1
  }

  return {
    from, to,
    fetched: days.length, matched, written, skipped,
    unmatched: { count: unmatched.size, emails: [...unmatched].slice(0, 10) },
    // One raw record lets you check Zoho's real field names after deploying.
    ...(dryRun ? { sample: result[0] ?? null } : {}),
  }
}
