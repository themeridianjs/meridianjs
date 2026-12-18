import { model } from "@meridianjs/framework-utils"

const ProjectExpense = model.define("project_expense", {
  id: model.id().primaryKey(),
  project_id: model.text(),
  amount: model.number(),
  /** YYYY-MM-DD */
  date: model.text(),
  description: model.text(),
  created_by: model.text().nullable(),
}, [
  { columns: ["project_id", "date"] },
])

export default ProjectExpense
