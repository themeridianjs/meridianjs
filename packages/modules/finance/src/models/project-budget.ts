import { model } from "@meridianjs/framework-utils"

/** What the client pays for a project (= its revenue). One row per project; whole currency units. */
const ProjectBudget = model.define("project_budget", {
  id: model.id().primaryKey(),
  project_id: model.text(),
  billing: model.enum(["retainer", "fixed", "tm"]),
  /** retainer: per month · fixed: contract total · tm: optional cap */
  amount: model.number().nullable(),
  /** tm only: billed per logged hour */
  billing_rate: model.number().nullable(),
  alert_threshold_pct: model.number().default(80),
  currency: model.text().default("INR"),
}, [
  { columns: ["project_id"], unique: true },
])

export default ProjectBudget
