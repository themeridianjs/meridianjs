import type { Response, NextFunction } from "express"
import { z } from "zod"
import { requirePermission } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { toYmd } from "@meridianjs/finance"
import { attendanceContext } from "../../../../utils/attendance.js"

const toDto = (r: any) => ({
  id: r.id,
  monthly_salary: r.monthly_salary,
  currency: r.currency,
  effective_from: toYmd(r.effective_from),
})

/** GET /admin/finance/salaries/:userId — salary history, newest first. */
export const GET = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.FINANCE_VIEW_SALARY)(req, res, async () => {
    try {
      const history = await (req.scope.resolve("financeModuleService") as any).listCostHistory(req.params.userId)
      res.json({ history: history.map(toDto).reverse() })
    } catch (err) {
      next(err)
    }
  })
}

const putSchema = z.object({
  monthly_salary: z.number().int().min(0).max(1_000_000_000),
  effective_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "effective_from must be YYYY-MM-DD").optional(),
  currency: z.string().trim().length(3).toUpperCase().optional(),
})

/** PUT /admin/finance/salaries/:userId — record a salary from a date (default today). Needs view_salary + manage. */
export const PUT = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.FINANCE_VIEW_SALARY)(req, res, () => {
    requirePermission(PERMISSIONS.FINANCE_MANAGE)(req, res, async () => {
      try {
        const parsed = putSchema.safeParse(req.body)
        if (!parsed.success) {
          return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join("; ") } })
        }
        const user = await (req.scope.resolve("userModuleService") as any).retrieveUser(req.params.userId).catch(() => null)
        if (!user) return res.status(404).json({ error: { message: "User not found" } })
        const { monthly_salary, effective_from = (await attendanceContext(req.scope)).today, currency = "INR" } = parsed.data
        const row = await (req.scope.resolve("financeModuleService") as any)
          .setSalary(req.params.userId, monthly_salary, effective_from, currency)
        res.json({ salary: toDto(row) })
      } catch (err) {
        next(err)
      }
    })
  })
}
