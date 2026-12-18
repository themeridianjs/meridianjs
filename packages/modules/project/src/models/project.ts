import { model } from "@meridianjs/framework-utils"

const Project = model.define("project", {
  id: model.id().primaryKey(),
  name: model.text(),
  /** Short uppercase code used as issue identifier prefix, e.g. "PROJ" */
  identifier: model.text(),
  description: model.text().nullable(),
  status: model.enum(["active", "archived", "paused"]).default("active"),
  visibility: model.enum(["private", "public", "workspace"]).default("private"),
  icon: model.text().nullable(),
  color: model.text().nullable(),
  /** Denormalized workspace reference — no FK constraint */
  workspace_id: model.text(),
  owner_id: model.text().nullable(),
  share_token: model.text().nullable(),
  // ── BRD commercials (hours only; money lives in the finance module) ──
  client_id: model.text().nullable(),
  project_type: model.enum(["retainer", "fixed", "tm"]).nullable(),
  /** Retainer projects: hours allocated per month */
  monthly_hours: model.number().nullable(),
  /** Fixed-price / time-and-material projects: total hours allocated */
  total_hours: model.number().nullable(),
  /** Retainer: unused monthly hours carry forward (true) or lapse (false) */
  hours_carry_forward: model.boolean().default(false),
  manager_id: model.text().nullable(),
  executive_id: model.text().nullable(),
  start_date: model.date().nullable(),
  end_date: model.date().nullable(),
  /** Arbitrary key/value storage for custom integrations */
  metadata: model.json().nullable(),
}, [
  { columns: ["workspace_id"] },
  { columns: ["identifier"], unique: true },
  { columns: ["client_id"] },
  { columns: ["manager_id"] },
])

export default Project
