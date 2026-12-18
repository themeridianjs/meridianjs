import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { api } from "../client"
import { projectKeys, type Project } from "./useProjects"

export type ClientStatus = "active" | "paused" | "churned"
export type ProjectType = "retainer" | "fixed" | "tm"

/** A workspace's client profile (the workspace is the client). */
export interface Client {
  id: string
  workspace_id: string
  industry: string | null
  status: ClientStatus
  account_owner_id: string | null
  start_date: string | null
  engagement: "retainer" | "project"
  /** Present only for `client:view_commercials` holders */
  retainer_amount_monthly?: number | null
  contract_value?: number | null
  billing_terms?: string | null
  currency: string
  created_at: string
}

/** Row of the agency-wide client directory. */
export interface ClientListItem {
  workspace: { id: string; name: string; slug: string; logo_url: string | null }
  profile: Client | null
  project_count: number
}

export interface ClientContact {
  id: string
  client_id: string
  name: string
  email: string | null
  phone: string | null
  designation: string | null
  receives_reports: boolean
}

/** BRD project fields (hours, type, PM/PE). */
export interface ProjectCommercials {
  project_type?: ProjectType | null
  monthly_hours?: number | null
  total_hours?: number | null
  hours_carry_forward?: boolean
  manager_id?: string | null
  executive_id?: string | null
  start_date?: string | null
  end_date?: string | null
}

export type ClientProject = Project & ProjectCommercials

export type ClientInput = Partial<Omit<Client, "id" | "workspace_id" | "created_at">>

export const clientKeys = {
  all: ["clients"] as const,
  list: () => [...clientKeys.all, "list"] as const,
  profile: (wsId: string) => [...clientKeys.all, wsId, "profile"] as const,
  contacts: (wsId: string) => [...clientKeys.all, wsId, "contacts"] as const,
}

export function useClients() {
  return useQuery({
    queryKey: clientKeys.list(),
    queryFn: () => api.get<{ clients: ClientListItem[] }>("/admin/clients"),
    select: (d) => d.clients,
  })
}

/** Creates the workspace (= client), its profile and first project. */
export function useCreateClient() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: { client: ClientInput & { name: string }; project: ProjectCommercials & { name?: string; identifier?: string } }) =>
      api.post<{ workspace: ClientListItem["workspace"]; client: Client; project: ClientProject }>("/admin/clients", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: clientKeys.all })
      qc.invalidateQueries({ queryKey: ["workspaces"] })
    },
  })
}

export function useClientProfile(workspaceId: string) {
  return useQuery({
    queryKey: clientKeys.profile(workspaceId),
    queryFn: () => api.get<{ client: Client | null }>(`/admin/workspaces/${workspaceId}/client`),
    select: (d) => d.client,
    enabled: !!workspaceId,
  })
}

export function useUpdateClientProfile(workspaceId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: ClientInput) => api.put<{ client: Client }>(`/admin/workspaces/${workspaceId}/client`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: clientKeys.all }),
  })
}

export function useClientContacts(workspaceId: string) {
  return useQuery({
    queryKey: clientKeys.contacts(workspaceId),
    queryFn: () => api.get<{ contacts: ClientContact[] }>(`/admin/workspaces/${workspaceId}/client/contacts`),
    select: (d) => d.contacts,
    enabled: !!workspaceId,
  })
}

export function useSaveClientContact(workspaceId: string) {
  const qc = useQueryClient()
  const base = `/admin/workspaces/${workspaceId}/client/contacts`
  return useMutation({
    mutationFn: ({ id, ...data }: Partial<ClientContact> & { name: string }) =>
      id ? api.put(`${base}/${id}`, data) : api.post(base, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: clientKeys.contacts(workspaceId) }),
  })
}

export function useDeleteClientContact(workspaceId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (contactId: string) => api.delete(`/admin/workspaces/${workspaceId}/client/contacts/${contactId}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: clientKeys.contacts(workspaceId) }),
  })
}

/** Adds a project with its BRD fields (type, hours, PM/PE). */
export function useCreateProjectWithCommercials() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: ProjectCommercials & { name: string; identifier: string; workspace_id: string }) =>
      api.post<{ project: ClientProject }>("/admin/projects", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: clientKeys.all })
      qc.invalidateQueries({ queryKey: projectKeys.all })
    },
  })
}

export function useUpdateProjectCommercials() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...data }: ProjectCommercials & { id: string }) =>
      api.put<{ project: ClientProject }>(`/admin/projects/${id}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: projectKeys.all }),
  })
}
