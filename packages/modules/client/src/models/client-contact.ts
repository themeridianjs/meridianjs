import { model } from "@meridianjs/framework-utils"

const ClientContact = model.define("client_contact", {
  id: model.id().primaryKey(),
  client_id: model.text(),
  name: model.text(),
  email: model.text().nullable(),
  phone: model.text().nullable(),
  designation: model.text().nullable(),
  /** Receives JSRs and reports */
  receives_reports: model.boolean().default(false),
}, [
  { columns: ["client_id"] },
])

export default ClientContact
