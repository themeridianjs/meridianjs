import { MeridianService } from "@meridianjs/framework-utils"
import type { MeridianContainer } from "@meridianjs/types"
import AllocationModel from "./models/allocation.js"

// Auto-generated CRUD: listResourceAllocations, retrieveResourceAllocation, createResourceAllocation, updateResourceAllocation, deleteResourceAllocation, ...
export class AllocationModuleService extends MeridianService({
  ResourceAllocation: AllocationModel,
}) {
  private readonly container: MeridianContainer

  constructor(container: MeridianContainer) {
    super(container)
    this.container = container
  }

  /** Allocations overlapping [from, to], optionally narrowed by extra filters. */
  async listOverlapping(from: string, to: string, filters: Record<string, unknown> = {}): Promise<any[]> {
    return (this as any).listResourceAllocations(
      { ...filters, start_date: { $lte: to }, end_date: { $gte: from } },
      { orderBy: { start_date: "ASC" } },
    )
  }
}
