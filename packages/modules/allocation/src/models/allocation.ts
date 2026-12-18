import { model } from "@meridianjs/framework-utils"

/** A person booked on a project for a period, in hours per week. Dates are "YYYY-MM-DD", inclusive. */
const Allocation = model.define("resource_allocation", {
  id: model.id().primaryKey(),
  user_id: model.text(),
  project_id: model.text(),
  start_date: model.text(),
  end_date: model.text(),
  hours_per_week: model.number(),
  note: model.text().nullable(),
  created_by: model.text().nullable(),
}, [
  { columns: ["user_id"] },
  { columns: ["project_id"] },
])

export default Allocation
