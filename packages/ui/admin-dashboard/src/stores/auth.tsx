import { hasPermission } from "@meridianjs/types"
import { createContext, useContext, useState, useEffect, useCallback, useMemo, type ReactNode } from "react"
import { api } from "../api/client"

interface User {
  id: string
  email: string
  first_name: string
  last_name: string
  avatar_url?: string | null
  designation?: string | null
  phone_number?: string | null
  google_id?: string | null
  roles: string[]
  permissions: string[]
}

export interface WorkspaceRef {
  id: string
  name: string
  slug: string
  logo_url?: string | null
}

interface AuthState {
  user: User | null
  token: string | null
  workspace: WorkspaceRef | null
  isAuthenticated: boolean
  login: (user: Omit<User, "roles" | "permissions">, token: string) => void
  logout: () => void
  setWorkspace: (w: WorkspaceRef | null) => void
  updateLocalUser: (updates: Partial<Omit<User, "roles" | "permissions">>) => void
}

const AuthContext = createContext<AuthState | null>(null)

const TOKEN_KEY = "meridian_token"
const USER_KEY = "meridian_user"
const WORKSPACE_KEY = "meridian_workspace"

function decodeTokenPayload(token: string): { roles: string[]; permissions: string[] } {
  try {
    // JWT uses base64url — replace url-safe chars and add padding before atob
    const base64url = token.split(".")[1]
    const base64 = base64url.replace(/-/g, "+").replace(/_/g, "/").padEnd(
      base64url.length + (4 - (base64url.length % 4)) % 4,
      "="
    )
    const payload = JSON.parse(atob(base64))
    return {
      roles: Array.isArray(payload.roles) ? payload.roles : [],
      permissions: Array.isArray(payload.permissions) ? payload.permissions : [],
    }
  } catch {
    return { roles: [], permissions: [] }
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const stored = localStorage.getItem(USER_KEY)
      const token = localStorage.getItem(TOKEN_KEY)
      if (!stored) return null
      const parsed = JSON.parse(stored) as User
      // Always re-derive from JWT — localStorage user.roles/permissions are untrusted
      const { roles, permissions } = token ? decodeTokenPayload(token) : { roles: [], permissions: [] }
      parsed.roles = roles
      parsed.permissions = permissions
      return parsed
    } catch {
      return null
    }
  })
  const [token, setToken] = useState<string | null>(() => {
    const storedToken = localStorage.getItem(TOKEN_KEY)
    const storedUser = localStorage.getItem(USER_KEY)
    // Clear orphaned token (token present but user data missing) synchronously
    // at startup — avoids a useEffect with a stale closure.
    if (storedToken && !storedUser) {
      localStorage.removeItem(TOKEN_KEY)
      return null
    }
    return storedToken
  })
  const [workspace, setWorkspaceState] = useState<WorkspaceRef | null>(() => {
    try {
      const stored = localStorage.getItem(WORKSPACE_KEY)
      return stored ? JSON.parse(stored) : null
    } catch {
      return null
    }
  })

  const login = useCallback((rawUser: Omit<User, "roles" | "permissions">, newToken: string) => {
    const { roles, permissions } = decodeTokenPayload(newToken)
    const userWithRoles: User = { ...rawUser, roles, permissions }
    setUser(userWithRoles)
    setToken(newToken)
    localStorage.setItem(TOKEN_KEY, newToken)
    localStorage.setItem(USER_KEY, JSON.stringify(userWithRoles))
  }, [])

  const logout = useCallback(() => {
    // Fire-and-forget: revoke the session on the server so the token can't be
    // reused. Use the api client so it targets BASE_URL — a raw relative
    // fetch("/auth/logout") would hit the dashboard origin (not the API) in
    // split-origin deployments and never actually revoke the token.
    if (localStorage.getItem(TOKEN_KEY)) {
      api.post("/auth/logout").catch(() => {})
    }
    setUser(null)
    setToken(null)
    setWorkspaceState(null)
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
    localStorage.removeItem(WORKSPACE_KEY)
  }, [])

  useEffect(() => {
    const handle = () => {
      // Guard against double-logout when multiple in-flight requests all 401
      if (localStorage.getItem(TOKEN_KEY)) logout()
    }
    window.addEventListener("meridian:unauthorized", handle)
    return () => window.removeEventListener("meridian:unauthorized", handle)
  }, [logout])

  const setWorkspace = useCallback((w: WorkspaceRef | null) => {
    setWorkspaceState(w)
    if (w) {
      localStorage.setItem(WORKSPACE_KEY, JSON.stringify(w))
    } else {
      localStorage.removeItem(WORKSPACE_KEY)
    }
  }, [])

  const updateLocalUser = useCallback((updates: Partial<Omit<User, "roles" | "permissions">>) => {
    setUser((prev) => {
      if (!prev) return prev
      const updated = { ...prev, ...updates }
      localStorage.setItem(USER_KEY, JSON.stringify(updated))
      return updated
    })
  }, [])

  const value = useMemo<AuthState>(
    () => ({
      user, token, workspace,
      isAuthenticated: !!token && !!user,
      login, logout, setWorkspace, updateLocalUser,
    }),
    [user, token, workspace, login, logout, setWorkspace, updateLocalUser]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error("useAuth must be used within AuthProvider")
  return ctx
}

/** Same rule the server enforces (strict finance keys are not bypassed by `admin`). */
export function usePermission(...perms: string[]): boolean {
  const { user } = useAuth()
  return perms.some((p) => hasPermission(user, p))
}
