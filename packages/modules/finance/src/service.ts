import { MeridianService } from "@meridianjs/framework-utils"
import type { MeridianContainer } from "@meridianjs/types"
import {
  EmployeeCostModel, ProjectBudgetModel, ProjectExpenseModel,
  BudgetChangeRequestModel, ProjectHoursLimitModel, FinanceAlertLogModel,
} from "./models/index.js"
import { toYmd, type SalaryRow } from "./cost.js"

// Auto-generated CRUD per key (listProjectBudgets, createProjectExpense, ...): listEmployeeCosts, createEmployeeCost, updateEmployeeCost, deleteEmployeeCost, ...
export class FinanceModuleService extends MeridianService({
  EmployeeCost: EmployeeCostModel,
  ProjectBudget: ProjectBudgetModel,
  ProjectExpense: ProjectExpenseModel,
  BudgetChangeRequest: BudgetChangeRequestModel,
  ProjectHoursLimit: ProjectHoursLimitModel,
  FinanceAlertLog: FinanceAlertLogModel,
}) {
  private readonly container: MeridianContainer

  constructor(container: MeridianContainer) {
    super(container)
    this.container = container
  }

  /** Salary history of one user, oldest first. */
  async listCostHistory(userId: string): Promise<any[]> {
    return (this as any).listEmployeeCosts({ user_id: userId }, { orderBy: { effective_from: "ASC" }, limit: Number.MAX_SAFE_INTEGER })
  }

  /** All salary rows grouped by user, oldest first (input for cost calculations). */
  async listAllHistories(): Promise<Map<string, SalaryRow[]>> {
    const rows: any[] = await (this as any).listEmployeeCosts({}, { orderBy: { effective_from: "ASC" }, limit: Number.MAX_SAFE_INTEGER })
    const byUser = new Map<string, SalaryRow[]>()
    for (const r of rows) {
      const list = byUser.get(r.user_id) ?? []
      list.push(r)
      byUser.set(r.user_id, list)
    }
    return byUser
  }

  /** Records a salary from a date. Same user + same date replaces that row instead of adding a duplicate. */
  async setSalary(userId: string, monthlySalary: number, effectiveFrom: string, currency = "INR"): Promise<any> {
    const history = await this.listCostHistory(userId)
    const same = history.find((r) => toYmd(r.effective_from) === effectiveFrom)
    if (same) return (this as any).updateEmployeeCost(same.id, { monthly_salary: monthlySalary, currency })
    return (this as any).createEmployeeCost({
      user_id: userId,
      monthly_salary: monthlySalary,
      currency,
      effective_from: effectiveFrom,
    })
  }

  async getBudget(projectId: string): Promise<any | null> {
    const [row] = await (this as any).listProjectBudgets({ project_id: projectId }, { limit: 1 })
    return row ?? null
  }

  /** Creates or updates the project's single budget row. */
  async upsertBudget(projectId: string, data: Record<string, unknown>): Promise<any> {
    const existing = await this.getBudget(projectId)
    if (existing) return (this as any).updateProjectBudget(existing.id, data)
    return (this as any).createProjectBudget({ project_id: projectId, ...data })
  }

  /** Replaces the project's hours limits with `limits` (rows not listed are removed). */
  async replaceHoursLimits(projectId: string, limits: { user_id: string; hours: number }[]): Promise<any[]> {
    const current: any[] = await (this as any).listProjectHoursLimits({ project_id: projectId })
    const wanted = new Map(limits.map((l) => [l.user_id, l.hours]))
    for (const row of current) {
      if (!wanted.has(row.user_id)) await (this as any).deleteProjectHoursLimit(row.id)
      else if (wanted.get(row.user_id) !== row.hours) await (this as any).updateProjectHoursLimit(row.id, { hours: wanted.get(row.user_id) })
      wanted.delete(row.user_id)
    }
    for (const [user_id, hours] of wanted) await (this as any).createProjectHoursLimit({ project_id: projectId, user_id, hours })
    return (this as any).listProjectHoursLimits({ project_id: projectId })
  }

  /**
   * Records an alert; returns false when the same alert (kind, project, user, level, period) was
   * already recorded, so callers send each alert once.
   */
  /** Decide a pending budget change request; false if it was already decided (by a concurrent call). */
  async decideChangeRequest(id: string, patch: { status: string; decided_by: string; decided_at: Date; decision_note: string | null }): Promise<boolean> {
    const repo = this.container.resolve<any>("budgetChangeRequestRepository")
    return (await repo.nativeUpdate({ id, status: "pending" }, { ...patch, updated_at: new Date() })) === 1
  }

  async recordAlert(alert: { kind: string; project_id: string; user_id?: string; level: number; period_key: string }): Promise<boolean> {
    const key = { ...alert, user_id: alert.user_id ?? "" }
    const [existing] = await (this as any).listFinanceAlertLogs(key, { limit: 1 })
    if (existing) return false
    try {
      await (this as any).createFinanceAlertLog(key)
      return true
    } catch {
      return false // unique index: another run recorded it first
    }
  }
}
