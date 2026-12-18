import { model } from "@meridianjs/framework-utils"

const OrgCalendar = model.define("org_calendar", {
  id: model.id().primaryKey(),
  // JSON object: { mon: true, tue: true, wed: true, thu: true, fri: true, sat: false, sun: false }
  working_days: model.json().nullable(),
  timezone: model.text().nullable(),
  // Cost settings: hourly cost = monthly salary / (working days in month x hours_per_day)
  hours_per_day: model.number().default(8),
  working_days_mode: model.enum(["calendar", "fixed"]).default("calendar"),
  fixed_working_days: model.number().nullable(),
})

export default OrgCalendar
