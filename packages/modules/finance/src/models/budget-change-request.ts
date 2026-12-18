import { model } from "@meridianjs/framework-utils"

const BudgetChangeRequest = model.define("budget_change_request", {
  id: model.id().primaryKey(),
  project_id: model.text(),
  requested_by: model.text(),
  current_amount: model.number().nullable(),
  requested_amount: model.number(),
  reason: model.text(),
  status: model.enum(["pending", "approved", "rejected"]).default("pending"),
  decided_by: model.text().nullable(),
  decided_at: model.date().nullable(),
  decision_note: model.text().nullable(),
}, [
  { columns: ["project_id"] },
  { columns: ["status"] },
])

export default BudgetChangeRequest
