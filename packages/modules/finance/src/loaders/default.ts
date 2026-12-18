import { createDefaultLoader } from "@meridianjs/framework-utils"
import EmployeeCostModel from "../models/employee-cost.js"

export default createDefaultLoader({
  models: [EmployeeCostModel],
  ormKey: "financeOrm",
})
