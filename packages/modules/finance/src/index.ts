import { Module } from "@meridianjs/framework-utils"
import { FinanceModuleService } from "./service.js"
import EmployeeCostModel from "./models/employee-cost.js"
import defaultLoader from "./loaders/default.js"

export default Module("financeModuleService", {
  service: FinanceModuleService,
  models: [EmployeeCostModel],
  loaders: [defaultLoader],
  linkable: { employee_cost: { tableName: "employee_cost", primaryKey: "id" } },
})

export { FinanceModuleService }
export * from "./cost.js"
