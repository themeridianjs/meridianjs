import type { Response, NextFunction } from "express"
import { requirePermission } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"

const toDto = (c: any) => ({
  working_days: c.working_days,
  timezone: c.timezone,
  hours_per_day: c.hours_per_day ?? 8,
  working_days_mode: c.working_days_mode ?? "calendar",
  fixed_working_days: c.fixed_working_days ?? null,
})

/** Integer in [min, max], or undefined when invalid. */
const intIn = (v: unknown, min: number, max: number) =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? (v as number) : undefined

export const GET = async (req: any, res: Response, next: NextFunction) => {
  try {
    const service = req.scope.resolve("orgCalendarModuleService") as any
    const calendar = await service.getOrCreateCalendar()
    res.json(toDto(calendar))
  } catch (err) {
    next(err)
  }
}

export const PUT = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.ORG_SETTINGS)(req, res, async () => {
    try {
      const service = req.scope.resolve("orgCalendarModuleService") as any
      const { working_days, timezone, hours_per_day, working_days_mode, fixed_working_days } = req.body

      const calendar = await service.getOrCreateCalendar()

      const updates: Record<string, unknown> = {}
      if (working_days && typeof working_days === "object") {
        const days = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
        const normalized: Record<string, boolean> = {}
        for (const day of days) {
          normalized[day] = working_days[day] === true
        }
        updates.working_days = normalized
      }
      if (timezone !== undefined) updates.timezone = timezone ?? null
      if (hours_per_day !== undefined) {
        const v = intIn(hours_per_day, 1, 24)
        if (v === undefined) return res.status(400).json({ error: { message: "hours_per_day must be a whole number from 1 to 24" } })
        updates.hours_per_day = v
      }
      if (working_days_mode !== undefined) {
        if (working_days_mode !== "calendar" && working_days_mode !== "fixed") {
          return res.status(400).json({ error: { message: "working_days_mode must be 'calendar' or 'fixed'" } })
        }
        updates.working_days_mode = working_days_mode
      }
      if (fixed_working_days !== undefined) {
        const v = fixed_working_days === null ? null : intIn(fixed_working_days, 1, 31)
        if (v === undefined) return res.status(400).json({ error: { message: "fixed_working_days must be a whole number from 1 to 31" } })
        updates.fixed_working_days = v
      }

      const updated = await service.updateOrgCalendar(calendar.id, updates)
      res.json(toDto(updated))
    } catch (err) {
      next(err)
    }
  })
}
