type Value = { PlainText: { Category: string; Amount: number } }
export type Group = {
  names: string[]
  records: (Value & {Date: Date})[]
  budgets: Value[]
}
export type Data = { variable: Group; fixed: Group; income: Group }

export function sum(values: number[]) {
  return values.reduce((a,b) => a+b,0)
}

function entries(group: Group, start: Date, count: number, allowBudget: boolean) {
  const days = Array.from({length: count}, (_,i) =>
    new Date(start.getFullYear(),start.getMonth(),i+1).getTime())
  const rows = group.names.map(name => {
    const budget = group.budgets.find(b => b.PlainText.Category === name)?.PlainText.Amount
    const found = new Map<number,number>()
    for (const r of group.records) {
      const time = r.Date.getTime()
      if (r.PlainText.Category === name && days.includes(time) && !found.has(time))
        found.set(time,r.PlainText.Amount)
    }
    const daily = days.map(day => found.get(day) ?? 0)
    const estimated = allowBudget && !found.size && budget !== undefined
    return { name, budget, daily, estimated, count: found.size,
      amount: estimated ? budget : sum(daily) }
  })
  return rows
}

export function month(data: Data, year: number, number: number, today: Date) {
  const start = new Date(year, number-1, 1)
  const length = new Date(year, number, 0).getDate()
  const future = start > today
  const count = future ? 0 : start.getFullYear() === today.getFullYear() &&
    start.getMonth() === today.getMonth() ? today.getDate() : length
  const variable = entries(data.variable,start,count,false)
  const fixed = entries(data.fixed,start,future?0:1,!future)
  const income = entries(data.income,start,future?0:1,!future)
  const all = [...variable,...fixed,...income]
  const actual = all.some(row => row.count)
  const estimated = all.some(row => row.estimated)
  const total = (rows: typeof all) => sum(rows.map(row => row.amount))
  const daily = Array.from({length: count}, (_,i) => sum(variable.map(row => row.daily[i])))
  const end = new Date(year,number-1,count+1)
  const excluded = [data.variable,data.fixed,data.income].reduce((n,g) =>
    n + g.records.filter(r => r.Date >= start && r.Date < end).length,0) - sum(all.map(row => row.count))
  return {number,length,variable,fixed,income,daily,actual,estimated,future,excluded,
    active: actual || estimated, earned: total(income), spent: total(variable)+total(fixed),
    balance: total(income)-total(variable)-total(fixed), fixedTotal: total(fixed),
    incomeBudget: total(income.filter(r=>r.estimated)),
    fixedBudget: total(fixed.filter(r=>r.estimated))}
}
export type Month = ReturnType<typeof month>
export function summary(months: Month[]) {
  const active = months.filter(m=>m.active)
  const earned = sum(active.map(m=>m.earned))
  const spent = sum(active.map(m=>m.spent))
  return {earned,spent,balance:earned-spent,count:active.length,
    average:active.length ? Math.round((earned-spent)/active.length) : null,
    onlyBudget:active.filter(m=>!m.actual).length}
}
