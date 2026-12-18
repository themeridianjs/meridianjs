import { MeridianService } from "@meridianjs/framework-utils"
import type { MeridianContainer } from "@meridianjs/types"
import EmployeeCostModel from "./models/employee-cost.js"
import { toYmd, type SalaryRow } from "./cost.js"

// Auto-generated CRUD: listEmployeeCosts, createEmployeeCost, updateEmployeeCost, deleteEmployeeCost, ...
export class FinanceModuleService extends MeridianService({
  EmployeeCost: EmployeeCostModel,
}) {
  private readonly container: MeridianContainer

  constructor(container: MeridianContainer) {
    super(container)
    this.container = container
  }

  /** Salary history of one user, oldest first. */
  async listCostHistory(userId: string): Promise<any[]> {
    return (this as any).listEmployeeCosts({ user_id: userId }, { orderBy: { effective_from: "ASC" } })
  }

  /** All salary rows grouped by user, oldest first (input for cost calculations). */
  async listAllHistories(): Promise<Map<string, SalaryRow[]>> {
    const rows: any[] = await (this as any).listEmployeeCosts({}, { orderBy: { effective_from: "ASC" } })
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
}
