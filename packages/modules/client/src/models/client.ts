import { model } from "@meridianjs/framework-utils"

// A workspace's client profile (one per workspace — the workspace IS the client).
// Money is stored in whole currency units (INR by default).
const Client = model.define("client", {
  id: model.id().primaryKey(),
  workspace_id: model.text(),
  /** Unused: the workspace name is the client name. Kept nullable for old rows. */
  name: model.text().nullable(),
  industry: model.text().nullable(),
  status: model.enum(["active", "paused", "churned"]).default("active"),
  account_owner_id: model.text().nullable(),
  start_date: model.date().nullable(),
  /** Visible to everyone who can see the client (PM dashboard shows the type). */
  engagement: model.enum(["retainer", "project"]).default("retainer"),
  // ── Commercials: only returned to `client:view_commercials` holders ──
  retainer_amount_monthly: model.number().nullable(),
  contract_value: model.number().nullable(),
  billing_terms: model.text().nullable(),
  currency: model.text().default("INR"),
  metadata: model.json().nullable(),
}, [
  { columns: ["workspace_id"] },
])

export default Client
