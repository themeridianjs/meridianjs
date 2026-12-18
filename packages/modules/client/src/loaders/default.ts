import { createDefaultLoader } from "@meridianjs/framework-utils"
import ClientModel from "../models/client.js"
import ClientContactModel from "../models/client-contact.js"

export default createDefaultLoader({
  models: [ClientModel, ClientContactModel],
  ormKey: "clientOrm",
})
