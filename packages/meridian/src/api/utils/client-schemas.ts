import { z } from "zod"

const money = z.number().int().nonnegative().nullable().optional()
const hours = z.number().int().nonnegative().nullable().optional()
const date = z.string().nullable().optional() // ISO date
const id = z.string().nullable().optional()

export const clientFieldsSchema = z.object({
  name: z.string().trim().min(1),
  industry: z.string().nullable().optional(),
  status: z.enum(["active", "paused", "churned"]).optional(),
  account_owner_id: id,
  start_date: date,
  engagement: z.enum(["retainer", "project"]).optional(),
  retainer_amount_monthly: money,
  contract_value: money,
  billing_terms: z.string().nullable().optional(),
  currency: z.string().length(3).optional(),
})

export const COMMERCIAL_INPUT_FIELDS = ["retainer_amount_monthly", "contract_value", "billing_terms", "currency"] as const

/** BRD project fields, shared by client creation and the project routes. */
export const projectCommercialsSchema = z.object({
  project_type: z.enum(["retainer", "fixed", "tm"]).nullable().optional(),
  monthly_hours: hours,
  total_hours: hours,
  hours_carry_forward: z.boolean().optional(),
  manager_id: id,
  executive_id: id,
  start_date: date,
  end_date: date,
})

export const contactSchema = z.object({
  name: z.string().trim().min(1),
  email: z.string().email().nullable().optional(),
  phone: z.string().nullable().optional(),
  designation: z.string().nullable().optional(),
  receives_reports: z.boolean().optional(),
})

/** All issues of a failed parse joined into one message, for a 400 response. */
export function zodMessage(error: z.ZodError): string {
  return error.issues.map((i) => (i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message)).join("; ") || "Invalid request"
}
