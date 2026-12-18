import type { Response, NextFunction } from "express"
import { z } from "zod"
import { requirePermission } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { attendanceContext, toDayDto, DATE_RE } from "../../../../../utils/attendance.js"

const isoOrNull = z.string().datetime({ offset: true }).nullable()
const putSchema = z.object({
  status: z.enum(["present", "leave", "half_day_leave"]),
  check_in_at: isoOrNull.optional(),
  check_out_at: isoOrNull.optional(),
  note: z.string().trim().max(500).nullable().optional(),
}).refine((b) => !(b.check_out_at && !b.check_in_at), { message: "check_out_at needs check_in_at" })
  .refine((b) => !(b.check_in_at && b.check_out_at && new Date(b.check_out_at) < new Date(b.check_in_at)), { message: "check_out_at is before check_in_at" })

async function ensureUser(req: any, res: Response): Promise<boolean> {
  if (!DATE_RE.test(req.params.date)) {
    res.status(400).json({ error: { message: "date must be YYYY-MM-DD" } })
    return false
  }
  const user = await (req.scope.resolve("userModuleService") as any).retrieveUser(req.params.id).catch(() => null)
  if (!user) {
    res.status(404).json({ error: { message: "User not found" } })
    return false
  }
  return true
}

/** PUT /admin/users/:id/attendance/:date — set anyone's day (org:settings). */
export const PUT = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.ORG_SETTINGS)(req, res, async () => {
    try {
      if (!(await ensureUser(req, res))) return
      const parsed = putSchema.safeParse(req.body)
      if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join("; ") } })
      const { status, check_in_at, check_out_at, note } = parsed.data
      const patch: Record<string, unknown> = { status, updated_by: req.user?.id ?? null }
      if (check_in_at !== undefined) patch.check_in_at = check_in_at ? new Date(check_in_at) : null
      if (check_out_at !== undefined) patch.check_out_at = check_out_at ? new Date(check_out_at) : null
      if (note !== undefined) patch.note = note || null
      const row = await (req.scope.resolve("attendanceModuleService") as any).upsertDay(req.params.id, req.params.date, patch)
      const ctx = await attendanceContext(req.scope)
      res.json({ day: toDayDto(req.params.date, row, ctx.isWorking(req.params.date), ctx.today) })
    } catch (err) {
      next(err)
    }
  })
}

/** DELETE /admin/users/:id/attendance/:date — clear the day back to "yet to check in" (org:settings). */
export const DELETE = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.ORG_SETTINGS)(req, res, async () => {
    try {
      if (!(await ensureUser(req, res))) return
      await (req.scope.resolve("attendanceModuleService") as any).clearDay(req.params.id, req.params.date)
      const ctx = await attendanceContext(req.scope)
      res.json({ day: toDayDto(req.params.date, null, ctx.isWorking(req.params.date), ctx.today) })
    } catch (err) {
      next(err)
    }
  })
}
