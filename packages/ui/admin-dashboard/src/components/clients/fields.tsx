import type { ReactNode } from "react"
import { useUserMap } from "@/api/hooks/useUsers"
import type { ProjectCommercials, ProjectType } from "@/api/hooks/useClients"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

const NONE = "__none" // Radix Select can't use "" as a value

export const PROJECT_TYPE_LABELS: Record<ProjectType, string> = {
  retainer: "Retainer",
  fixed: "Fixed price",
  tm: "Time & material",
}

/** Wraps its control in a <label>, so the control gets the label as its accessible name. */
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-xs font-medium leading-none">
        {label}
        {hint && <span className="ml-1.5 font-normal text-muted-foreground">{hint}</span>}
      </span>
      {children}
    </label>
  )
}

export function userLabel(u: { first_name?: string | null; last_name?: string | null; email?: string } | null | undefined) {
  if (!u) return "—"
  return `${u.first_name ?? ""} ${u.last_name ?? ""}`.trim() || u.email || "—"
}

/** Picks anyone in the org (or nobody). Chosen PM/PE are added to the workspace by the server. */
export function MemberSelect({ value, onChange, placeholder = "Select person" }: {
  value: string | null | undefined
  onChange: (id: string | null) => void
  placeholder?: string
}) {
  const { data: userMap } = useUserMap()
  const people = [...(userMap ?? new Map()).entries()].sort((a, b) => a[1].name.localeCompare(b[1].name))
  return (
    <Select value={value || NONE} onValueChange={(v) => onChange(v === NONE ? null : v)}>
      <SelectTrigger className="h-9 text-sm"><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE} className="text-sm text-muted-foreground">None</SelectItem>
        {people.map(([id, u]) => (
          <SelectItem key={id} value={id} className="text-sm">{u.name}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

const toInt = (v: string) => (v === "" ? null : Math.max(0, Math.round(Number(v))))

/** Project type, hours, carry-forward, PM/PE and dates (BRD §3/§8). */
export function ProjectCommercialsFields({ value, onChange }: {
  value: ProjectCommercials
  onChange: (next: ProjectCommercials) => void
}) {
  const set = (patch: Partial<ProjectCommercials>) => onChange({ ...value, ...patch })
  const isRetainer = value.project_type === "retainer"
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Project type">
          <Select value={value.project_type ?? NONE} onValueChange={(v) => set({ project_type: v === NONE ? null : (v as ProjectType) })}>
            <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE} className="text-sm text-muted-foreground">Not set</SelectItem>
              {(Object.keys(PROJECT_TYPE_LABELS) as ProjectType[]).map((t) => (
                <SelectItem key={t} value={t} className="text-sm">{PROJECT_TYPE_LABELS[t]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {isRetainer ? (
          <Field label="Monthly hours">
            <Input type="number" min={0} value={value.monthly_hours ?? ""} onChange={(e) => set({ monthly_hours: toInt(e.target.value) })} />
          </Field>
        ) : (
          <Field label="Total hours">
            <Input type="number" min={0} value={value.total_hours ?? ""} onChange={(e) => set({ total_hours: toInt(e.target.value) })} />
          </Field>
        )}
      </div>
      {isRetainer && (
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>
            Carry forward unused hours
            <span className="block text-xs text-muted-foreground">Otherwise unused monthly hours lapse</span>
          </span>
          <Switch checked={!!value.hours_carry_forward} onCheckedChange={(c) => set({ hours_carry_forward: c })} />
        </label>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Project Manager">
          <MemberSelect value={value.manager_id} onChange={(id) => set({ manager_id: id })} />
        </Field>
        <Field label="Project Executive">
          <MemberSelect value={value.executive_id} onChange={(id) => set({ executive_id: id })} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Start date">
          <Input type="date" value={value.start_date?.slice(0, 10) ?? ""} onChange={(e) => set({ start_date: e.target.value || null })} />
        </Field>
        <Field label="End date">
          <Input type="date" value={value.end_date?.slice(0, 10) ?? ""} onChange={(e) => set({ end_date: e.target.value || null })} />
        </Field>
      </div>
    </div>
  )
}

/** "120 h / month" or "400 h total" for a project. */
export function hoursLabel(p: ProjectCommercials): string {
  if (p.project_type === "retainer") return p.monthly_hours != null ? `${p.monthly_hours} h / month` : "—"
  return p.total_hours != null ? `${p.total_hours} h total` : "—"
}
