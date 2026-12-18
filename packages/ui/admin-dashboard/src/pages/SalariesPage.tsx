import { useMemo, useState, type FormEvent } from "react"
import { format } from "date-fns"
import { Link } from "react-router-dom"
import { Search, Wallet } from "lucide-react"
import { toast } from "sonner"
import { useSalaries, useSalaryHistory, useSetSalary, type SalaryRow } from "@/api/hooks/useSalaries"
import { usePermission } from "@/stores/auth"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Field } from "@/components/clients/fields"
import { cn } from "@/lib/utils"

const inr = (n: number | null | undefined) => (n == null ? "—" : `₹${n.toLocaleString("en-IN")}`)
const day = (d: string | null) => (d ? format(new Date(`${d}T00:00:00`), "MMM d, yyyy") : "—")
const COLS = "md:grid-cols-[2fr_1fr_1fr_1fr]"

/** Salaries & hourly cost (finance:view_salary only). */
export function SalariesPage() {
  const { data, isLoading, isError, error, refetch } = useSalaries()
  const canEdit = usePermission("finance:manage")
  const [search, setSearch] = useState("")
  const [editing, setEditing] = useState<SalaryRow | null>(null)

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    const all = data?.salaries ?? []
    return q ? all.filter((r) => `${r.name} ${r.email} ${r.designation ?? ""}`.toLowerCase().includes(q)) : all
  }, [data, search])

  return (
    <div className="p-2 pb-24 md:pb-2">
      <div className="bg-white dark:bg-card border border-border rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div>
            <h1 className="text-base font-semibold">Salaries & cost</h1>
            <p className="text-xs text-muted-foreground">
              Hourly cost this month = salary ÷ ({data?.working_days ?? "…"} working days × {data?.hours_per_day ?? "…"} h). Visible only to people with salary access.
            </p>
          </div>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8 h-8 w-[200px] text-xs bg-transparent" />
          </div>
        </div>

        <div className={cn("hidden md:grid items-center px-6 py-2.5 border-b border-border text-xs font-medium text-[#6b7280]", COLS)}>
          <span>Person</span><span>Monthly salary</span><span>Effective from</span><span>Hourly cost</span>
        </div>

        {isLoading ? (
          <div className="divide-y divide-border">
            {[1, 2, 3].map((i) => <div key={i} className="px-6 py-3"><Skeleton className="h-4 w-48" /></div>)}
          </div>
        ) : isError ? (
          <div className="flex flex-col items-center justify-center py-16 text-center gap-2">
            <p className="text-sm font-medium">Couldn't load salaries</p>
            <p className="text-sm text-muted-foreground">{(error as Error)?.message ?? "The server returned an error."}</p>
            <Button size="sm" variant="outline" onClick={() => refetch()}>Retry</Button>
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center mb-3">
              <Wallet className="h-5 w-5 text-muted-foreground" />
            </div>
            <p className="text-sm font-medium">{search ? "No one matches" : "No people yet"}</p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {rows.map((r) => (
              <div
                key={r.user_id}
                role={canEdit ? "button" : undefined}
                tabIndex={canEdit ? 0 : undefined}
                onClick={() => canEdit && setEditing(r)}
                onKeyDown={(e) => canEdit && (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setEditing(r))}
                className={cn("w-full text-left grid grid-cols-1 items-center px-4 md:px-6 py-3 gap-1 md:gap-2 transition-colors", canEdit && "cursor-pointer hover:bg-[#f9fafb] dark:hover:bg-muted/30", COLS)}
              >
                <span className="min-w-0">
                  <Link to={`/people/${r.user_id}`} onClick={(e) => e.stopPropagation()} className="block text-sm font-medium truncate hover:underline w-fit">{r.name}</Link>
                  <span className="block text-xs text-muted-foreground truncate">{r.designation ?? r.email}</span>
                </span>
                <span className="text-sm">{inr(r.monthly_salary)}</span>
                <span className="hidden md:block text-sm text-muted-foreground">{day(r.effective_from)}</span>
                <span className="text-sm text-muted-foreground">{r.hourly_cost == null ? "—" : `${inr(r.hourly_cost)}/h`}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <SalaryDialog row={editing} onClose={() => setEditing(null)} />
    </div>
  )
}

function SalaryDialog({ row, onClose }: { row: SalaryRow | null; onClose: () => void }) {
  const { data: history = [] } = useSalaryHistory(row?.user_id ?? null)
  const setSalary = useSetSalary()
  const [amount, setAmount] = useState("")
  const [from, setFrom] = useState("")

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const n = Number(amount)
    if (!row || amount === "" || !Number.isInteger(n) || n < 0) return toast.error("Enter a whole amount in rupees")
    setSalary.mutate(
      { userId: row.user_id, monthly_salary: n, effective_from: from || format(new Date(), "yyyy-MM-dd") },
      {
        onSuccess: () => { toast.success("Salary saved"); close() },
        onError: (err: any) => toast.error(err?.message ?? "Failed to save salary"),
      },
    )
  }
  const close = () => { setAmount(""); setFrom(""); onClose() }

  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && close()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Salary · {row?.name}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <Field label="Monthly salary" hint="INR">
            <Input type="number" min={0} step={1} autoFocus value={amount} placeholder={row?.monthly_salary?.toString() ?? ""} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Effective from" hint="Defaults to today; earlier periods keep the old salary">
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          {history.length > 0 && (
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-1">History</p>
              <ul className="text-sm divide-y divide-border border border-border rounded-md">
                {history.map((h) => (
                  <li key={h.id} className="flex justify-between px-3 py-1.5">
                    <span className="text-muted-foreground">{day(h.effective_from)}</span>
                    <span>{inr(h.monthly_salary)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <DialogFooter>
            <Button type="button" size="sm" variant="ghost" onClick={close}>Cancel</Button>
            <Button type="submit" size="sm" disabled={setSalary.isPending}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
