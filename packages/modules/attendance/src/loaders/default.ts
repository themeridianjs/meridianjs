import { createDefaultLoader } from "@meridianjs/framework-utils"
import AttendanceModel from "../models/attendance.js"

export default createDefaultLoader({
  models: [AttendanceModel],
  ormKey: "attendanceOrm",
})
