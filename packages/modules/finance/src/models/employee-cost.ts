import { model } from "@meridianjs/framework-utils"

/** One row per salary change; the row with the latest effective_from <= a date is the salary on that date. */
const EmployeeCost = model.define("employee_cost", {
  id: model.id().primaryKey(),
  user_id: model.text(),
  monthly_salary: model.number(),
  currency: model.text().default("INR"),
  effective_from: model.date(),
}, [
  { columns: ["user_id", "effective_from"] },
])

export default EmployeeCost
