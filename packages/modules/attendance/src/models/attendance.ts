import { model } from "@meridianjs/framework-utils"

/** One row per person per working day. No row = yet to check in. */
const Attendance = model.define("attendance", {
  id: model.id().primaryKey(),
  user_id: model.text(),
  /** "YYYY-MM-DD" in the org timezone; text so it never shifts with server time zones */
  date: model.text(),
  status: model.enum(["present", "leave", "half_day_leave"]).default("present"),
  check_in_at: model.date().nullable(),
  check_out_at: model.date().nullable(),
  note: model.text().nullable(),
  updated_by: model.text().nullable(),
}, [
  { columns: ["user_id", "date"], unique: true },
  { columns: ["date"] },
])

export default Attendance
