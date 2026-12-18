import { model } from "@meridianjs/framework-utils"

/** Hours a member may log on a project: per month for retainer projects, in total otherwise. */
const ProjectHoursLimit = model.define("project_hours_limit", {
  id: model.id().primaryKey(),
  project_id: model.text(),
  user_id: model.text(),
  hours: model.number(),
}, [
  { columns: ["project_id", "user_id"], unique: true },
])

export default ProjectHoursLimit
