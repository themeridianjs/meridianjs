import { Module } from "@meridianjs/framework-utils"
import { AttendanceModuleService } from "./service.js"
import AttendanceModel from "./models/attendance.js"
import defaultLoader from "./loaders/default.js"

export default Module("attendanceModuleService", {
  service: AttendanceModuleService,
  models: [AttendanceModel],
  loaders: [defaultLoader],
  linkable: { attendance: { tableName: "attendance", primaryKey: "id" } },
})

export { AttendanceModuleService }
export * from "./status.js"
