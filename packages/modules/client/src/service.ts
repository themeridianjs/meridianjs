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

  /** The workspace's client profile, or null if none was saved yet. */
  async getProfile(workspaceId: string): Promise<any | null> {
    // shortcut: one-per-workspace is enforced here, not by a unique index; add one once old duplicate rows are gone
    const [row] = await (this as any).listClients({ workspace_id: workspaceId }, { orderBy: { created_at: "ASC" }, limit: 1 })
    return row ?? null
  }

  /** Creates or updates the workspace's client profile. */
  async upsertProfile(workspaceId: string, data: Record<string, unknown>): Promise<any> {
    const existing = await this.getProfile(workspaceId)
    if (existing) return (this as any).updateClient(existing.id, data)
    return (this as any).createClient({ ...data, workspace_id: workspaceId })
  }
}
