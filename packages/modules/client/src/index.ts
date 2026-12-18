import { Module } from "@meridianjs/framework-utils"
import { ClientModuleService } from "./service.js"
import ClientModel from "./models/client.js"
import ClientContactModel from "./models/client-contact.js"
import defaultLoader from "./loaders/default.js"

export default Module("clientModuleService", {
  service: ClientModuleService,
  models: [ClientModel, ClientContactModel],
  loaders: [defaultLoader],
  linkable: { client: { tableName: "client", primaryKey: "id" } },
})

export { ClientModuleService }
