import { createDefaultLoader } from "@meridianjs/framework-utils"
import { FINANCE_MODELS } from "../models/index.js"

export default createDefaultLoader({
  models: FINANCE_MODELS,
  ormKey: "financeOrm",
})
