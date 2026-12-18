import type { Response, NextFunction } from "express"
import { can } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { requireProjectFinance } from "../../../../../utils/project-finance.js"

/** DELETE /admin/projects/:id/expenses/:expenseId — `finance:manage`. */
export const DELETE = async (req: any, res: Response, next: NextFunction) => {
  try {
    if (!can(req, PERMISSIONS.FINANCE_MANAGE)) {
      res.status(403).json({ error: { message: "Only Management can delete expenses" } })
      return
    }
    const found = await requireProjectFinance(req, res, "money")
    if (!found) return
    const finance = req.scope.resolve("financeModuleService") as any
    const [row] = await finance.listProjectExpenses({ id: req.params.expenseId, project_id: found.project.id }, { limit: 1 })
    if (!row) {
      res.status(404).json({ error: { message: "Expense not found" } })
      return
    }
    await finance.deleteProjectExpense(row.id)
    res.status(204).end()
  } catch (err) {
    next(err)
  }
}
