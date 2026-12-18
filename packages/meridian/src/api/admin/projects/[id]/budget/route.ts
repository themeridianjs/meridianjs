import type { Response, NextFunction } from "express"
import { can } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { budgetSchema, requireProjectFinance, toBudgetDto } from "../../../../utils/project-finance.js"
import { zodMessage } from "../../../../utils/resource-planning.js"

/** GET /admin/projects/:id/budget — finance viewers of the project. */
export const GET = async (req: any, res: Response, next: NextFunction) => {
  try {
    const found = await requireProjectFinance(req, res, "money")
    if (!found) return
    const budget = await (req.scope.resolve("financeModuleService") as any).getBudget(found.project.id)
    res.json({ budget: budget ? toBudgetDto(budget) : null })
  } catch (err) {
    next(err)
  }
}

/** PUT /admin/projects/:id/budget — `finance:manage` sets billing type, amount, rate and alert threshold. */
export const PUT = async (req: any, res: Response, next: NextFunction) => {
  try {
    if (!can(req, PERMISSIONS.FINANCE_MANAGE)) {
      res.status(403).json({ error: { message: "Only Management can set project budgets" } })
      return
    }
    const found = await requireProjectFinance(req, res, "money")
    if (!found) return
    const parsed = budgetSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({ error: { message: zodMessage(parsed.error) } })
      return
    }
    const d = parsed.data
    const budget = await (req.scope.resolve("financeModuleService") as any).upsertBudget(found.project.id, {
      billing: d.billing,
      amount: d.amount ?? null,
      billing_rate: d.billing === "tm" ? d.billing_rate ?? null : null,
      ...(d.alert_threshold_pct !== undefined ? { alert_threshold_pct: d.alert_threshold_pct } : {}),
      ...(d.currency ? { currency: d.currency } : {}),
    })
    res.json({ budget: toBudgetDto(budget) })
  } catch (err) {
    next(err)
  }
}
