import type { Response, NextFunction } from "express"
import { can } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { expenseSchema, requireProjectFinance, toExpenseDto } from "../../../../utils/project-finance.js"
import { zodMessage } from "../../../../utils/resource-planning.js"

/** GET /admin/projects/:id/expenses — finance viewers of the project, newest first. */
export const GET = async (req: any, res: Response, next: NextFunction) => {
  try {
    const found = await requireProjectFinance(req, res, "money")
    if (!found) return
    const rows = await (req.scope.resolve("financeModuleService") as any)
      .listProjectExpenses({ project_id: found.project.id }, { orderBy: { date: "DESC" }, limit: 100000 })
    res.json({ expenses: (rows as any[]).map(toExpenseDto) })
  } catch (err) {
    next(err)
  }
}

/** POST /admin/projects/:id/expenses — `finance:manage`. */
export const POST = async (req: any, res: Response, next: NextFunction) => {
  try {
    if (!can(req, PERMISSIONS.FINANCE_MANAGE)) {
      res.status(403).json({ error: { message: "Only Management can record expenses" } })
      return
    }
    const found = await requireProjectFinance(req, res, "money")
    if (!found) return
    const parsed = expenseSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({ error: { message: zodMessage(parsed.error) } })
      return
    }
    const row = await (req.scope.resolve("financeModuleService") as any)
      .createProjectExpense({ ...parsed.data, project_id: found.project.id, created_by: req.user?.id ?? null })
    res.status(201).json({ expense: toExpenseDto(row) })
  } catch (err) {
    next(err)
  }
}
