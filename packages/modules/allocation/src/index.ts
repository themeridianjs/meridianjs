import { Module } from "@meridianjs/framework-utils"
import { AllocationModuleService } from "./service.js"
import AllocationModel from "./models/allocation.js"
import defaultLoader from "./loaders/default.js"

export default Module("allocationModuleService", {
  service: AllocationModuleService,
  models: [AllocationModel],
  loaders: [defaultLoader],
  linkable: { resource_allocation: { tableName: "resource_allocation", primaryKey: "id" } },
})

export { AllocationModuleService }
export * from "./planning.js"
