import { MeridianService } from "@meridianjs/framework-utils"
import type { MeridianContainer } from "@meridianjs/types"
import ClientModel from "./models/client.js"
import ClientContactModel from "./models/client-contact.js"

// Auto-generated CRUD: listClients, retrieveClient, createClient, updateClient, deleteClient,
// and the same for ClientContact(s).
export class ClientModuleService extends MeridianService({
  Client: ClientModel,
  ClientContact: ClientContactModel,
}) {
  private readonly container: MeridianContainer

  constructor(container: MeridianContainer) {
    super(container)
    this.container = container
  }
}
