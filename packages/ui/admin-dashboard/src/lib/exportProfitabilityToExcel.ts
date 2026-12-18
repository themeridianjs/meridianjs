import type { Profitability } from "@/api/hooks/useProfitability"

const LEVEL_TITLE = { project: "Project", client: "Client", department: "Department", individual: "Person", agency: "Agency" } as const

/** One sheet with the current level's rows and total. */
export async function exportProfitabilityToExcel(data: Profitability): Promise<void> {
  const ExcelJS = await import("exceljs")
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet(`${LEVEL_TITLE[data.level]} profitability`)
  ws.addRow([`${LEVEL_TITLE[data.level]} profitability, ${data.from} to ${data.to} (${data.currency})`]).font = { bold: true, size: 13 }
  ws.addRow([])
  const head = ws.addRow([LEVEL_TITLE[data.level], "Hours", "Revenue", "Labour cost", "Expenses", "Total cost", "Profit", "Margin %", "Note"])
  head.font = { bold: true }
  head.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF4F4F5" } } })
  const note = (r: Profitability["rows"][number]) =>
    r.flag === "no_budget" ? "No budget" : r.flag === "no_dates" ? "Fixed fee without dates or total hours" : r.missing_revenue ? "Some projects have no revenue" : ""
  for (const r of data.rows) {
    ws.addRow([r.label, r.hours, r.revenue, r.labour_cost, r.expenses, r.actual_cost, r.profit, r.margin_pct, note(r)])
  }
  const t = data.total
  ws.addRow(["Total", t.hours, t.revenue, t.labour_cost, t.expenses, t.actual_cost, t.profit, t.margin_pct, ""]).font = { bold: true }
  ws.columns.forEach((col, i) => {
    col.width = i === 0 ? 36 : i === 8 ? 34 : 14
    if (i >= 2 && i <= 6) col.numFmt = "#,##0"
    if (i === 1 || i === 7) col.numFmt = "0.0"
  })
  ws.views = [{ state: "frozen", ySplit: 3 }]

  const buffer = await wb.xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([buffer as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }))
  const a = document.createElement("a")
  a.href = url
  a.download = `profitability-${data.level}-${data.from}_${data.to}.xlsx`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
