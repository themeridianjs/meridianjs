import { useQuery } from "@tanstack/react-query"
import { api } from "../client"

export interface AppConfig {
  maxChildIssueDepth: number
  googleOAuthEnabled: boolean
  appName?: string
  logoUrl?: string
  workspaceLabel?: string
}

export function useAppConfig() {
  return useQuery({
    queryKey: ["app-config"],
    queryFn: () => api.get<AppConfig>("/admin/config"),
    staleTime: Infinity,
  })
}

/** What this install calls a workspace (config `admin.workspaceLabel`), e.g. { one: "Client", many: "Clients", lower: "client", lowerMany: "clients" }. */
export function useWorkspaceLabel() {
  const one = useAppConfig().data?.workspaceLabel || "Workspace"
  const many = `${one}s`
  return { one, many, lower: one.toLowerCase(), lowerMany: many.toLowerCase() }
}
