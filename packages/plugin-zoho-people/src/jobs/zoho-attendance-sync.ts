import type { MeridianContainer, ScheduledJobConfig } from "@meridianjs/types"
import { isConfigured } from "../options.js"
import { dateIn, syncAttendance } from "../sync.js"
import type { ZohoPeopleOptions } from "../zoho.js"

/** Hourly: pull yesterday + today from Zoho People, so late check-outs land too. */
export default async function fn(container: MeridianContainer): Promise<void> {
  const logger = container.resolve("logger") as any
  const opts = container.resolve("zohoPeopleOptions") as ZohoPeopleOptions
  if (!isConfigured(opts)) return
  try {
    const s = await syncAttendance(container, opts, dateIn(opts.timezone, -1), dateIn(opts.timezone))
    logger.info(`[job:zoho-attendance-sync] ${s.from}..${s.to}: fetched ${s.fetched}, wrote ${s.written}, unmatched ${s.unmatched.count}`)
  } catch (err: any) {
    logger.error(`[job:zoho-attendance-sync] ${err.message}`)
  }
}

export const config: ScheduledJobConfig = {
  name: "zoho-attendance-sync",
  schedule: "0 * * * *", // hourly
}
