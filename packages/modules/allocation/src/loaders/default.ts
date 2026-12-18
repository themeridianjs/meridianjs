import { createDefaultLoader } from "@meridianjs/framework-utils"
import AllocationModel from "../models/allocation.js"

export default createDefaultLoader({
  models: [AllocationModel],
  ormKey: "allocationOrm",
})
