import { model } from "@meridianjs/framework-utils"

/** One row per alert sent; the unique key makes each alert fire once per level per period. */
const FinanceAlertLog = model.define("finance_alert_log", {
  id: model.id().primaryKey(),
  kind: model.enum(["project_hours", "member_hours", "budget"]),
  project_id: model.text(),
  /** "" for project-level alerts (NULLs would not collide in the unique index) */
  user_id: model.text().default(""),
  level: model.number(),
  /** "YYYY-MM" for retainer months, "total" otherwise */
  period_key: model.text(),
}, [
  { columns: ["kind", "project_id", "user_id", "level", "period_key"], unique: true },
])

export default FinanceAlertLog
