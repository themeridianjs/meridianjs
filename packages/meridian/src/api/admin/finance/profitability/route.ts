import type { Response, NextFunction } from "express"
import { PROFIT_LEVELS, type ProfitLevel } from "@meridianjs/finance"
import { MONTH_RE } from "../../../utils/project-finance.js"
import { loadProfitability, profitLevels } from "../../../utils/profitability.js"

/**
 * GET /admin/finance/profitability?level=project|client|department|individual|agency&from=YYYY-MM&to=YYYY-MM
 * project/client: finance:view_all (all) or view_project_totals (own projects); department/individual:
 * finance:view_salary; agency: finance:view_all. Returns the levels the caller may open as `levels`.
 */
export const GET = async (req: any, res: Response, next: NextFunction) => {
  try {
    const levels = profitLevels(req)
    if (!levels.length) {
      res.status(403).json({ error: { message: "You do not have access to profitability reports" } })
      return
    }
    const level = (typeof req.query.level === "string" ? req.query.level : levels[0]) as ProfitLevel
    if (!PROFIT_LEVELS.includes(level)) {
      res.status(400).json({ error: { message: `level must be one of ${PROFIT_LEVELS.join(", ")}` } })
      return
    }
    if (!levels.includes(level)) {
      res.status(403).json({ error: { message: "You do not have access to this level" } })
      return
    }
    const thisMonth = new Date().toISOString().slice(0, 7)
    const from = typeof req.query.from === "string" ? req.query.from : thisMonth
    const to = typeof req.query.to === "string" ? req.query.to : from
    if (!MONTH_RE.test(from) || !MONTH_RE.test(to) || from > to) {
      res.status(400).json({ error: { message: "from and to must be YYYY-MM with from ≤ to" } })
      return
    }
    res.json({ ...(await loadProfitability(req, level, { from, to })), levels })
  } catch (err) {
    next(err)
  }
}
