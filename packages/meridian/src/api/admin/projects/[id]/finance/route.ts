import type { Response, NextFunction } from "express"
import { can } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { loadFinanceContext, loadProjectFinance, MONTH_RE, requireProjectFinance } from "../../../../utils/project-finance.js"

/**
 * GET /admin/projects/:id/finance?month=YYYY-MM — hours for anyone with project access; money totals
 * for finance viewers (PMs: own projects); per-person cost only with `finance:view_salary`.
 */
export const GET = async (req: any, res: Response, next: NextFunction) => {
  try {
    const found = await requireProjectFinance(req, res)
    if (!found) return
    const ctx = await loadFinanceContext(req.scope)
    const month = typeof req.query.month === "string" ? req.query.month : ctx.today.slice(0, 7)
    if (!MONTH_RE.test(month)) {
      res.status(400).json({ error: { message: "month must be YYYY-MM" } })
      return
    }
    const { access } = found
    const data = await loadProjectFinance(req.scope, found.project, month, { money: access.money, costLines: access.costLines, ctx })
    res.json({
      ...data,
      access: {
        money: access.money,
        cost_lines: access.costLines,
        manage: access.money && can(req, PERMISSIONS.FINANCE_MANAGE),
        request_change: access.manages && can(req, PERMISSIONS.FINANCE_REQUEST_BUDGET_CHANGE),
        edit_limits: can(req, PERMISSIONS.FINANCE_MANAGE) || (access.manages && can(req, PERMISSIONS.RESOURCE_ALLOCATE)),
      },
    })
  } catch (err) {
    next(err)
  }
}
