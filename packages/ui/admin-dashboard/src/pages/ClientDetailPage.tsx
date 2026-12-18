import { Fragment, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"
import { ArrowLeft, Pencil, Plus, Trash2 } from "lucide-react"
import {
  useClient, useUpdateClient, useDeleteClient, useClientContacts, useSaveClientContact, useDeleteClientContact,
  useClientProjects, useCreateClientProject, useUpdateProjectCommercials,
  type Client, type ClientContact, type ClientInput, type ClientProject, type ProjectCommercials,
} from "@/api/hooks/useClients"
import { useUserMap } from "@/api/hooks/useUsers"
import { useAuth, usePermission } from "@/stores/auth"
import { ApiError } from "@/api/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Field, MemberSelect, ProjectCommercialsFields, PROJECT_TYPE_LABELS, hoursLabel } from "@/components/clients/fields"

const errMsg = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback)
const inr = (n: number | null | undefined) => (n == null ? "—" : `₹${n.toLocaleString("en-IN")}`)
const toInt = (v: string) => (v === "" ? null : Math.max(0, Math.round(Number(v))))

export function ClientDetailPage() {
  const { workspace, clientId = "" } = useParams<{ workspace: string; clientId: string }>()
  const navigate = useNavigate()
  const { data: client, isLoading } = useClient(clientId)
  const canManage = usePermission("client:manage")
  const del = useDeleteClient()

  if (isLoading) return <div className="p-6"><Skeleton className="h-6 w-64" /></div>
  if (!client) return <div className="p-6 text-sm text-muted-foreground">Client not found.</div>

  return (
    <div className="p-2 pb-24 md:pb-2">
      <div className="bg-white dark:bg-card border border-border rounded-xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-border">
          <div className="flex items-center gap-3 min-w-0">
            <Link to={`/${workspace}/clients`} className="text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /></Link>
            <h1 className="text-base font-semibold truncate">{client.name}</h1>
            <span className="text-xs text-muted-foreground capitalize">{client.status}</span>
          </div>
          {canManage && (
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive"
              onClick={() => {
                if (!confirm(`Delete ${client.name}? Only clients without projects can be deleted.`)) return
                del.mutate(client.id, {
                  onSuccess: () => { toast.success("Client deleted"); navigate(`/${workspace}/clients`) },
                  onError: (e) => toast.error(errMsg(e, "Failed to delete client")),
                })
              }}
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </Button>
          )}
        </div>
        <Tabs defaultValue="overview" className="px-6 py-4">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="contacts">Contacts</TabsTrigger>
            <TabsTrigger value="projects">Projects</TabsTrigger>
          </TabsList>
          <TabsContent value="overview" className="pt-4"><OverviewTab client={client} canManage={canManage} /></TabsContent>
          <TabsContent value="contacts" className="pt-4"><ContactsTab clientId={client.id} canManage={canManage} /></TabsContent>
          <TabsContent value="projects" className="pt-4"><ProjectsTab clientId={client.id} /></TabsContent>
        </Tabs>
      </div>
    </div>
  )
}

// ── Overview ────────────────────────────────────────────────────────────────

function OverviewTab({ client, canManage }: { client: Client; canManage: boolean }) {
  const { data: userMap } = useUserMap()
  const update = useUpdateClient(client.id)
  const [draft, setDraft] = useState<ClientInput | null>(null)
  const showCommercials = "retainer_amount_monthly" in client // server only sends these to Management

  if (draft) {
    const set = (p: Partial<ClientInput>) => setDraft((d) => ({ ...d!, ...p }))
    return (
      <form
        className="max-w-xl space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          update.mutate(draft, {
            onSuccess: () => { toast.success("Client updated"); setDraft(null) },
            onError: (err) => toast.error(errMsg(err, "Failed to update client")),
          })
        }}
      >
        <Field label="Name"><Input value={draft.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Industry"><Input value={draft.industry ?? ""} onChange={(e) => set({ industry: e.target.value || null })} /></Field>
          <Field label="Status">
            <Select value={draft.status} onValueChange={(v) => set({ status: v as Client["status"] })}>
              <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                {["active", "paused", "churned"].map((s) => <SelectItem key={s} value={s} className="text-sm capitalize">{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Account owner"><MemberSelect value={draft.account_owner_id} onChange={(id) => set({ account_owner_id: id })} /></Field>
          <Field label="Start date"><Input type="date" value={draft.start_date?.slice(0, 10) ?? ""} onChange={(e) => set({ start_date: e.target.value || null })} /></Field>
        </div>
        {showCommercials && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Retainer / month" hint="INR"><Input type="number" min={0} value={draft.retainer_amount_monthly ?? ""} onChange={(e) => set({ retainer_amount_monthly: toInt(e.target.value) })} /></Field>
            <Field label="Contract value" hint="INR"><Input type="number" min={0} value={draft.contract_value ?? ""} onChange={(e) => set({ contract_value: toInt(e.target.value) })} /></Field>
            <Field label="Billing terms"><Input value={draft.billing_terms ?? ""} onChange={(e) => set({ billing_terms: e.target.value || null })} /></Field>
          </div>
        )}
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={update.isPending || !draft.name.trim()}>Save</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setDraft(null)}>Cancel</Button>
        </div>
      </form>
    )
  }

  const rows: [string, string][] = [
    ["Industry", client.industry ?? "—"],
    ["Engagement", client.engagement === "project" ? "Project-based" : "Retainer"],
    ["Account owner", client.account_owner_id ? userMap?.get(client.account_owner_id)?.name ?? "—" : "—"],
    ["Start date", client.start_date?.slice(0, 10) ?? "—"],
  ]
  if (showCommercials) {
    rows.push(["Retainer / month", inr(client.retainer_amount_monthly)], ["Contract value", inr(client.contract_value)], ["Billing terms", client.billing_terms ?? "—"])
  }
  return (
    <div className="max-w-xl space-y-4">
      <dl className="grid grid-cols-[160px_1fr] gap-y-2 text-sm">
        {rows.map(([k, v]) => (<Fragment key={k}><dt className="text-muted-foreground">{k}</dt><dd>{v}</dd></Fragment>))}
      </dl>
      {canManage && (
        <Button size="sm" variant="outline" onClick={() => setDraft({ ...client })}>
          <Pencil className="h-3.5 w-3.5" />
          Edit
        </Button>
      )}
    </div>
  )
}

// ── Contacts ────────────────────────────────────────────────────────────────

function ContactsTab({ clientId, canManage }: { clientId: string; canManage: boolean }) {
  const { data: contacts = [] } = useClientContacts(clientId)
  const save = useSaveClientContact(clientId)
  const remove = useDeleteClientContact(clientId)
  const [editing, setEditing] = useState<Partial<ClientContact> | null>(null)

  return (
    <div className="space-y-3">
      <div className="divide-y divide-border border border-border rounded-lg">
        {contacts.length === 0 && <p className="px-4 py-6 text-sm text-muted-foreground text-center">No contacts yet.</p>}
        {contacts.map((c) => (
          <div key={c.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
            <div className="flex-1 min-w-0">
              <p className="font-medium truncate">{c.name}{c.designation && <span className="font-normal text-muted-foreground"> · {c.designation}</span>}</p>
              <p className="text-xs text-muted-foreground truncate">{[c.email, c.phone].filter(Boolean).join(" · ") || "—"}</p>
            </div>
            {c.receives_reports && <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">Receives JSRs</span>}
            {canManage && (
              <>
                <Button size="icon-sm" variant="ghost" onClick={() => setEditing(c)} aria-label="Edit contact"><Pencil className="h-3.5 w-3.5" /></Button>
                <Button size="icon-sm" variant="ghost" aria-label="Delete contact" onClick={() => remove.mutate(c.id, { onError: (e) => toast.error(errMsg(e, "Failed to delete contact")) })}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </>
            )}
          </div>
        ))}
      </div>
      {canManage && <Button size="sm" variant="outline" onClick={() => setEditing({ name: "", receives_reports: false })}><Plus className="h-3.5 w-3.5" />Add contact</Button>}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing?.id ? "Edit contact" : "Add contact"}</DialogTitle></DialogHeader>
          {editing && (
            <form
              id="contact-form"
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault()
                save.mutate({ ...editing, name: editing.name ?? "" }, {
                  onSuccess: () => setEditing(null),
                  onError: (err) => toast.error(errMsg(err, "Failed to save contact")),
                })
              }}
            >
              <Field label="Name"><Input autoFocus value={editing.name ?? ""} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Email"><Input type="email" value={editing.email ?? ""} onChange={(e) => setEditing({ ...editing, email: e.target.value || null })} /></Field>
                <Field label="Phone"><Input value={editing.phone ?? ""} onChange={(e) => setEditing({ ...editing, phone: e.target.value || null })} /></Field>
              </div>
              <Field label="Designation"><Input value={editing.designation ?? ""} onChange={(e) => setEditing({ ...editing, designation: e.target.value || null })} /></Field>
              <label className="flex items-center justify-between text-sm">
                Receives JSRs and reports
                <Switch checked={!!editing.receives_reports} onCheckedChange={(c) => setEditing({ ...editing, receives_reports: c })} />
              </label>
            </form>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            <Button type="submit" form="contact-form" disabled={save.isPending || !editing?.name?.trim()}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ── Projects ────────────────────────────────────────────────────────────────

function ProjectsTab({ clientId }: { clientId: string }) {
  const { workspace } = useAuth()
  const { data: projects = [] } = useClientProjects(clientId)
  const { data: userMap } = useUserMap()
  const canCreate = usePermission("project:create")
  const canUpdate = usePermission("project:update")
  const create = useCreateClientProject(clientId)
  const update = useUpdateProjectCommercials(clientId)
  // `id` set → editing an existing project; otherwise adding a new one
  const [form, setForm] = useState<(ProjectCommercials & { id?: string; name?: string; identifier?: string }) | null>(null)
  const name = (id?: string | null) => (id ? userMap?.get(id)?.name ?? "—" : "—")

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form) return
    const { id, name: pName, identifier, ...fields } = form
    const done = { onSuccess: () => setForm(null), onError: (err: unknown) => toast.error(errMsg(err, "Failed to save project")) }
    if (id) update.mutate({ id, ...fields }, done)
    else create.mutate({ ...fields, name: pName ?? "", identifier: identifier ?? "", workspace_id: workspace?.id ?? "" }, done)
  }

  return (
    <div className="space-y-3">
      <div className="border border-border rounded-lg overflow-hidden">
        <div className="hidden md:grid grid-cols-[2fr_1fr_1fr_1fr_1fr_40px] px-4 py-2 border-b border-border text-xs font-medium text-[#6b7280]">
          <span>Project</span><span>Type</span><span>Hours</span><span>Manager</span><span>Executive</span><span />
        </div>
        {projects.length === 0 && <p className="px-4 py-6 text-sm text-muted-foreground text-center">No projects yet.</p>}
        {projects.map((p: ClientProject) => (
          <div key={p.id} className="grid grid-cols-1 md:grid-cols-[2fr_1fr_1fr_1fr_1fr_40px] items-center px-4 py-2.5 text-sm border-b border-border last:border-0">
            <Link to={`/${workspace?.slug}/projects/${p.identifier}/board`} className="font-medium hover:underline truncate">
              <span className="font-mono text-[10px] text-indigo-700 bg-indigo-50 dark:bg-indigo-950/50 dark:text-indigo-300 px-1 py-0.5 rounded mr-2">{p.identifier}</span>
              {p.name}
            </Link>
            <span className="text-muted-foreground">{p.project_type ? PROJECT_TYPE_LABELS[p.project_type] : "—"}</span>
            <span className="text-muted-foreground">{hoursLabel(p)}</span>
            <span className="text-muted-foreground truncate">{name(p.manager_id)}</span>
            <span className="text-muted-foreground truncate">{name(p.executive_id)}</span>
            {canUpdate && (
              <Button size="icon-sm" variant="ghost" aria-label="Edit project hours" onClick={() => setForm({
                id: p.id, project_type: p.project_type, monthly_hours: p.monthly_hours, total_hours: p.total_hours,
                hours_carry_forward: p.hours_carry_forward, manager_id: p.manager_id, executive_id: p.executive_id,
                start_date: p.start_date, end_date: p.end_date,
              })}>
                <Pencil className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        ))}
      </div>
      {canCreate && <Button size="sm" variant="outline" onClick={() => setForm({ project_type: "retainer", name: "", identifier: "" })}><Plus className="h-3.5 w-3.5" />Add project</Button>}

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{form?.id ? "Edit project" : "Add project"}</DialogTitle></DialogHeader>
          {form && (
            <form id="project-form" onSubmit={submit} className="space-y-4">
              {!form.id && (
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Project name"><Input autoFocus value={form.name ?? ""} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
                  <Field label="Key"><Input className="font-mono" maxLength={5} value={form.identifier ?? ""} onChange={(e) => setForm({ ...form, identifier: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") })} /></Field>
                </div>
              )}
              <ProjectCommercialsFields value={form} onChange={(next) => setForm({ ...form, ...next })} />
            </form>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button>
            <Button type="submit" form="project-form" disabled={create.isPending || update.isPending || (!form?.id && (!form?.name?.trim() || !form?.identifier?.trim()))}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
