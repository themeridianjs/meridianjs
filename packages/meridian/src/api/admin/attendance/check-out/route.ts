import type { Response, NextFunction } from "express"
import { attendanceContext, toDayDto } from "../../../utils/attendance.js"

/** POST /admin/attendance/check-out — check yourself out for today. */
export const POST = async (req: any, res: Response, next: NextFunction) => {
  try {
    const svc = req.scope.resolve("attendanceModuleService") as any
    const ctx = await attendanceContext(req.scope)
    const row = await svc.getDay(req.user.id, ctx.today)
    if (!row?.check_in_at) return res.status(409).json({ error: { message: "You haven't checked in today" } })
    if (row.check_out_at) return res.status(409).json({ error: { message: "Already checked out today" } })
    const updated = await svc.upsertDay(req.user.id, ctx.today, { check_out_at: new Date(), updated_by: req.user.id })
    res.json({ day: toDayDto(ctx.today, updated, ctx.isWorking(ctx.today)) })
  } catch (err) {
    next(err)
  }
}
