import { useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import { format } from "date-fns"
import { Building2, Plus, Search } from "lucide-react"
import { useClients, type ClientStatus } from "@/api/hooks/useClients"
import { useUserMap } from "@/api/hooks/useUsers"
import { useAuth, usePermission } from "@/stores/auth"
import { useWorkspaceLabel } from "@/api/hooks/useAppConfig"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { CreateClientDrawer } from "@/components/clients/CreateClientDrawer"
import { cn } from "@/lib/utils"

const STATUS_DOT: Record<ClientStatus, string> = {
  active: "bg-emerald-500",
  paused: "bg-amber-500",
  churned: "bg-zinc-400",
}
const COLS = "md:grid-cols-[2fr_1fr_1fr_1fr_80px_1fr]"

/** Agency-wide directory: every workspace (= client) the user can see. */
export function ClientsPage() {
  const { setWorkspace } = useAuth()
  const label = useWorkspaceLabel()
  const navigate = useNavigate()
  const { data: clients = [], isLoading } = useClients()
  const { data: userMap } = useUserMap()
  const canManage = usePermission("client:manage")
  const [status, setStatus] = useState<"all" | ClientStatus>("all")
  const [search, setSearch] = useState("")
  const [createOpen, setCreateOpen] = useState(false)

  const filtered = useMemo(
    () => clients.filter((c) =>
      (status === "all" || (c.profile?.status ?? "active") === status) &&
      (!search || c.workspace.name.toLowerCase().includes(search.toLowerCase()))
    ),
    [clients, status, search]
  )

  return (
    <div className="p-2 pb-24 md:pb-2">
      <div className="bg-white dark:bg-card border border-border rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h1 className="text-base font-semibold">All {label.lowerMany}</h1>
          {canManage && (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              Add {label.lower}
            </Button>
          )}
        </div>

        <div className="flex flex-col gap-2 px-4 md:px-6 py-3 border-b border-border md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-1">
            {(["all", "active", "paused", "churned"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setStatus(s)}
                className={cn(
                  "px-3 h-7 rounded-md text-xs font-medium transition-colors",
                  status === s ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground hover:bg-muted"
                )}
              >
                {s === "all" ? "All" : s.charAt(0).toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8 h-8 w-full md:w-[200px] text-xs bg-transparent" />
          </div>
        </div>

        <div className={cn("hidden md:grid items-center px-6 py-2.5 border-b border-border text-xs font-medium text-[#6b7280]", COLS)}>
          <span>{label.one}</span><span>Industry</span><span>Engagement</span><span>Account owner</span><span>Projects</span><span>Since</span>
        </div>

        {isLoading ? (
          <div className="divide-y divide-border">
            {[1, 2, 3].map((i) => <div key={i} className="px-6 py-3"><Skeleton className="h-4 w-48" /></div>)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center mb-3">
              <Building2 className="h-5 w-5 text-muted-foreground" />
            </div>
            <p className="text-sm font-medium mb-1">{clients.length ? `No ${label.lowerMany} match` : `No ${label.lowerMany} yet`}</p>
            <p className="text-sm text-muted-foreground">
              {clients.length ? "Try adjusting your filters." : canManage ? `Add a ${label.lower} to create its first project.` : `${label.many} you belong to appear here.`}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {filtered.map(({ workspace: w, profile: c, project_count }) => (
              <button
                key={w.id}
                onClick={() => {
                  setWorkspace({ id: w.id, name: w.name, slug: w.slug, logo_url: w.logo_url })
                  navigate(`/${w.slug}/projects`)
                }}
                className={cn("w-full text-left grid grid-cols-1 items-center px-4 md:px-6 py-3 gap-2 hover:bg-[#f9fafb] dark:hover:bg-muted/30 transition-colors", COLS)}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", STATUS_DOT[c?.status ?? "active"])} />
                  <span className="text-sm font-medium truncate">{w.name}</span>
                </span>
                <span className="hidden md:block text-sm text-muted-foreground truncate">{c?.industry ?? "—"}</span>
                <span className="hidden md:block text-sm text-muted-foreground capitalize">{c ? (c.engagement === "project" ? "Project-based" : "Retainer") : "—"}</span>
                <span className="hidden md:block text-sm text-muted-foreground truncate">{c?.account_owner_id ? userMap?.get(c.account_owner_id)?.name ?? "—" : "—"}</span>
                <span className="hidden md:block text-sm text-muted-foreground">{project_count}</span>
                <span className="hidden md:block text-sm text-muted-foreground">{c?.start_date ? format(new Date(c.start_date), "MMM d, yyyy") : "—"}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <CreateClientDrawer open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  )
}
