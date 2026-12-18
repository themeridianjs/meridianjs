import { Module } from "@meridianjs/framework-utils"
import { FinanceModuleService } from "./service.js"
import { FINANCE_MODELS } from "./models/index.js"
import defaultLoader from "./loaders/default.js"

export default Module("financeModuleService", {
  service: FinanceModuleService,
  models: FINANCE_MODELS,
  loaders: [defaultLoader],
  linkable: { employee_cost: { tableName: "employee_cost", primaryKey: "id" } },
})

export { FinanceModuleService }
export * from "./cost.js"
export * from "./project-finance.js"
export * from "./profitability.js"
