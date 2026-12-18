import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { api } from "../client"
import { buildQuery } from "@/lib/buildQuery"
import { useAuth } from "@/stores/auth"
import { projectKeys, type Project } from "./useProjects"

export type ClientStatus = "active" | "paused" | "churned"
export type ProjectType = "retainer" | "fixed" | "tm"

export interface Client {
  id: string
  workspace_id: string
  name: string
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
  project_count?: number
  created_at: string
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

export type ClientProject = Project & ProjectCommercials & { client_id: string | null }

export type ClientInput = Partial<Omit<Client, "id" | "workspace_id" | "project_count" | "created_at">> & { name: string }

export const clientKeys = {
  all: ["clients"] as const,
  list: (wsId?: string) => [...clientKeys.all, "list", wsId] as const,
  detail: (id: string) => [...clientKeys.all, id] as const,
  contacts: (id: string) => [...clientKeys.all, id, "contacts"] as const,
  projects: (id: string) => [...clientKeys.all, id, "projects"] as const,
}

export function useClients() {
  const { workspace } = useAuth()
  return useQuery({
    queryKey: clientKeys.list(workspace?.id),
    queryFn: () => api.get<{ clients: Client[] }>(`/admin/clients${buildQuery({ workspace_id: workspace?.id })}`),
    select: (d) => d.clients,
    enabled: !!workspace?.id,
  })
}

export function useClient(id: string) {
  return useQuery({
    queryKey: clientKeys.detail(id),
    queryFn: () => api.get<{ client: Client }>(`/admin/clients/${id}`),
    select: (d) => d.client,
    enabled: !!id,
  })
}

export function useCreateClient() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: { workspace_id: string; client: ClientInput; project: ProjectCommercials & { name?: string; identifier?: string } }) =>
      api.post<{ client: Client; project: ClientProject }>("/admin/clients", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: clientKeys.all })
      qc.invalidateQueries({ queryKey: projectKeys.all })
    },
  })
}

export function useUpdateClient(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Partial<ClientInput>) => api.put<{ client: Client }>(`/admin/clients/${id}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: clientKeys.all }),
  })
}

export function useDeleteClient() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.delete(`/admin/clients/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: clientKeys.all }),
  })
}

export function useClientContacts(clientId: string) {
  return useQuery({
    queryKey: clientKeys.contacts(clientId),
    queryFn: () => api.get<{ contacts: ClientContact[] }>(`/admin/clients/${clientId}/contacts`),
    select: (d) => d.contacts,
    enabled: !!clientId,
  })
}

export function useSaveClientContact(clientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...data }: Partial<ClientContact> & { name: string }) =>
      id
        ? api.put(`/admin/clients/${clientId}/contacts/${id}`, data)
        : api.post(`/admin/clients/${clientId}/contacts`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: clientKeys.contacts(clientId) }),
  })
}

export function useDeleteClientContact(clientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (contactId: string) => api.delete(`/admin/clients/${clientId}/contacts/${contactId}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: clientKeys.contacts(clientId) }),
  })
}

export function useClientProjects(clientId: string) {
  return useQuery({
    queryKey: clientKeys.projects(clientId),
    queryFn: () => api.get<{ projects: ClientProject[] }>(`/admin/clients/${clientId}/projects`),
    select: (d) => d.projects,
    enabled: !!clientId,
  })
}

/** Adds another project under a client (BRD: more projects can be added later). */
export function useCreateClientProject(clientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: ProjectCommercials & { name: string; identifier: string; workspace_id: string }) =>
      api.post<{ project: ClientProject }>("/admin/projects", { ...data, client_id: clientId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: clientKeys.all })
      qc.invalidateQueries({ queryKey: projectKeys.all })
    },
  })
}

export function useUpdateProjectCommercials(clientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...data }: ProjectCommercials & { id: string }) =>
      api.put<{ project: ClientProject }>(`/admin/projects/${id}`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: clientKeys.projects(clientId) })
      qc.invalidateQueries({ queryKey: projectKeys.all })
    },
  })
}
