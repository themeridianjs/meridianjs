/** Thrown when a workspace with the same slug already exists (HTTP 409). */
export class WorkspaceExistsError extends Error {
  status = 409
  code = "WORKSPACE_EXISTS"
  constructor(public workspace: { id: string; name: string; slug: string }) {
    super(`A workspace named "${workspace.name}" already exists.`)
  }
}

/** Slug for a new workspace; throws WorkspaceExistsError if it is taken. */
export async function newWorkspaceSlug(workspaceService: any, name: string): Promise<string> {
  const slug = workspaceService.generateSlug(name.trim())
  const existing = await workspaceService.retrieveWorkspaceBySlug(slug)
  if (existing) throw new WorkspaceExistsError({ id: existing.id, name: existing.name, slug: existing.slug })
  return slug
}
