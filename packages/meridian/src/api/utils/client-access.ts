import { can } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"

const COMMERCIAL_FIELDS = ["retainer_amount_monthly", "contract_value", "billing_terms"] as const

/** Client as returned by the API: commercials only for `client:view_commercials` holders. */
export function toClientDto(client: any, req: any): any {
  const dto = { ...client }
  if (!can(req, PERMISSIONS.CLIENT_VIEW_COMMERCIALS)) {
    for (const f of COMMERCIAL_FIELDS) delete dto[f]
  }
  return dto
}
