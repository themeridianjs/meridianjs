import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { useAuth, usePermission } from "@/stores/auth"
import { useCreateClient, type ClientInput, type ProjectCommercials } from "@/api/hooks/useClients"
import { ApiError } from "@/api/client"
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerBody, DrawerFooter } from "@/components/ui/drawer"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Field, MemberSelect, ProjectCommercialsFields } from "./fields"
import { useWorkspaceLabel } from "@/api/hooks/useAppConfig"

type NewClient = ClientInput & { name: string }
const EMPTY_CLIENT: NewClient = { name: "", engagement: "retainer" }
const EMPTY_PROJECT: ProjectCommercials = { project_type: "retainer", hours_carry_forward: false }

const toInt = (v: string) => (v === "" ? null : Math.max(0, Math.round(Number(v))))

export function CreateClientDrawer({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { setWorkspace } = useAuth()
  const label = useWorkspaceLabel()
  const navigate = useNavigate()
  const canSeeCommercials = usePermission("client:view_commercials")
  const create = useCreateClient()
  const [client, setClient] = useState<NewClient>(EMPTY_CLIENT)
  const [project, setProject] = useState<ProjectCommercials & { name?: string; identifier?: string }>(EMPTY_PROJECT)

  const setC = (patch: Partial<NewClient>) => setClient((c) => ({ ...c, ...patch }))
  const close = () => {
    onOpenChange(false)
    setClient(EMPTY_CLIENT)
    setProject(EMPTY_PROJECT)
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!client.name.trim()) return
    create.mutate(
      { client, project: { ...project, identifier: project.identifier || undefined } },
      {
        onSuccess: ({ workspace }) => {
          toast.success(`${workspace.name} added with its first project`)
          close()
          setWorkspace({ id: workspace.id, name: workspace.name, slug: workspace.slug, logo_url: workspace.logo_url })
          navigate(`/${workspace.slug}/projects`)
        },
        onError: (err) => toast.error(err instanceof ApiError ? err.message : `Failed to create ${label.lower}`),
      }
    )
  }

  return (
    <Drawer open={open} onOpenChange={(o) => !o && close()} dismissible={false}>
      <DrawerContent className="max-w-lg">
        <DrawerHeader>
          <DrawerTitle>Add {label.lower}</DrawerTitle>
        </DrawerHeader>
        <form onSubmit={submit} className="flex flex-col flex-1 overflow-hidden">
          <DrawerBody className="space-y-6">
            <section className="space-y-4">
              <Field label={`${label.one} name`}>
                <Input autoFocus value={client.name} onChange={(e) => setC({ name: e.target.value })} placeholder="Acme Foods" />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Industry">
                  <Input value={client.industry ?? ""} onChange={(e) => setC({ industry: e.target.value || null })} />
                </Field>
                <Field label="Start date">
                  <Input type="date" value={client.start_date ?? ""} onChange={(e) => setC({ start_date: e.target.value || null })} />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Account owner">
                  <MemberSelect value={client.account_owner_id} onChange={(id) => setC({ account_owner_id: id })} />
                </Field>
                <Field label="Engagement">
                  <Select value={client.engagement} onValueChange={(v) => setC({ engagement: v as ClientInput["engagement"] })}>
                    <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="retainer" className="text-sm">Retainer</SelectItem>
                      <SelectItem value="project" className="text-sm">Project-based</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              {canSeeCommercials && (
                <div className="grid grid-cols-2 gap-3">
                  {client.engagement === "retainer" ? (
                    <Field label="Retainer / month" hint="INR">
                      <Input type="number" min={0} value={client.retainer_amount_monthly ?? ""} onChange={(e) => setC({ retainer_amount_monthly: toInt(e.target.value) })} />
                    </Field>
                  ) : (
                    <Field label="Contract value" hint="INR">
                      <Input type="number" min={0} value={client.contract_value ?? ""} onChange={(e) => setC({ contract_value: toInt(e.target.value) })} />
                    </Field>
                  )}
                  <Field label="Billing terms">
                    <Input value={client.billing_terms ?? ""} onChange={(e) => setC({ billing_terms: e.target.value || null })} placeholder="Net 30" />
                  </Field>
                </div>
              )}
            </section>

            <section className="space-y-4 border-t border-border pt-5">
              <div>
                <h3 className="text-sm font-semibold">First project</h3>
                <p className="text-xs text-muted-foreground">Created with the client so tasks and hours can be tracked straight away.</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Project name" hint="defaults to client name">
                  <Input value={project.name ?? ""} onChange={(e) => setProject((p) => ({ ...p, name: e.target.value }))} placeholder={client.name} />
                </Field>
                <Field label="Key" hint="optional">
                  <Input
                    className="font-mono"
                    maxLength={5}
                    value={project.identifier ?? ""}
                    onChange={(e) => setProject((p) => ({ ...p, identifier: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") }))}
                  />
                </Field>
              </div>
              <ProjectCommercialsFields value={project} onChange={(next) => setProject((p) => ({ ...p, ...next }))} />
            </section>
          </DrawerBody>
          <DrawerFooter>
            <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
            <Button type="submit" disabled={!client.name.trim() || create.isPending}>
              {create.isPending ? "Creating…" : "Create client"}
            </Button>
          </DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  )
}
