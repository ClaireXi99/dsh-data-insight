import { parseFile, type DataRow } from './parser.js'

interface QueryOptions {
  filter?: string
  groupBy?: string
  aggregate?: string
  sortBy?: string
  limit: number
}

export async function queryData(path: string, opts: QueryOptions) {
  const { headers, rows } = parseFile(path)
  let result = rows

  if (opts.filter) {
    result = applyFilter(result, opts.filter)
  }

  if (opts.groupBy) {
    return applyGroupBy(result, opts.groupBy, opts.aggregate ?? 'count', opts.sortBy, opts.limit)
  }

  if (opts.sortBy) {
    result = applySort(result, opts.sortBy)
  }

  const limited = result.slice(0, opts.limit)

  return {
    totalMatched: result.length,
    returned: limited.length,
    columns: headers,
    rows: limited,
  }
}

function applyFilter(rows: DataRow[], filter: string): DataRow[] {
  const conditions = filter.split(/\s+AND\s+/i)
  return rows.filter(row => conditions.every(cond => evaluateCondition(row, cond.trim())))
}

function evaluateCondition(row: DataRow, condition: string): boolean {
  const match = condition.match(/^(\w+)\s*(==|!=|>=|<=|>|<|contains)\s*(.+)$/)
  if (!match) return true

  const [, col, op, rawVal] = match
  const rowVal = row[col]
  const cmpVal = rawVal.replace(/^["']|["']$/g, '')

  if (rowVal === null) return false

  const numRow = typeof rowVal === 'number' ? rowVal : Number(rowVal)
  const numCmp = Number(cmpVal)
  const useNumeric = !isNaN(numRow) && !isNaN(numCmp)

  switch (op) {
    case '==': return useNumeric ? numRow === numCmp : String(rowVal) === cmpVal
    case '!=': return useNumeric ? numRow !== numCmp : String(rowVal) !== cmpVal
    case '>': return useNumeric ? numRow > numCmp : String(rowVal) > cmpVal
    case '<': return useNumeric ? numRow < numCmp : String(rowVal) < cmpVal
    case '>=': return useNumeric ? numRow >= numCmp : String(rowVal) >= cmpVal
    case '<=': return useNumeric ? numRow <= numCmp : String(rowVal) <= cmpVal
    case 'contains': return String(rowVal).toLowerCase().includes(cmpVal.toLowerCase())
    default: return true
  }
}

function applyGroupBy(
  rows: DataRow[],
  groupCol: string,
  aggregate: string,
  sortBy?: string,
  limit?: number,
) {
  const groups = new Map<string, DataRow[]>()
  for (const row of rows) {
    const key = String(row[groupCol] ?? 'null')
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(row)
  }

  const [aggFn, aggCol] = aggregate.includes(':') ? aggregate.split(':') : [aggregate, '']

  let results = [...groups.entries()].map(([key, groupRows]) => {
    const result: Record<string, unknown> = { [groupCol]: key }

    switch (aggFn) {
      case 'count':
        result.count = groupRows.length
        break
      case 'sum': {
        const nums = groupRows.map(r => r[aggCol]).filter(v => typeof v === 'number') as number[]
        result[`sum_${aggCol}`] = nums.reduce((s, n) => s + n, 0)
        break
      }
      case 'mean': {
        const nums = groupRows.map(r => r[aggCol]).filter(v => typeof v === 'number') as number[]
        result[`mean_${aggCol}`] = nums.length > 0 ? Math.round((nums.reduce((s, n) => s + n, 0) / nums.length) * 1000) / 1000 : null
        break
      }
      case 'min': {
        const nums = groupRows.map(r => r[aggCol]).filter(v => typeof v === 'number') as number[]
        result[`min_${aggCol}`] = nums.length > 0 ? Math.min(...nums) : null
        break
      }
      case 'max': {
        const nums = groupRows.map(r => r[aggCol]).filter(v => typeof v === 'number') as number[]
        result[`max_${aggCol}`] = nums.length > 0 ? Math.max(...nums) : null
        break
      }
    }

    return result
  })

  if (sortBy) {
    const desc = sortBy.startsWith('-')
    const col = desc ? sortBy.slice(1) : sortBy
    results.sort((a, b) => {
      const va = a[col] as number ?? 0
      const vb = b[col] as number ?? 0
      return desc ? vb - va : va - vb
    })
  }

  return {
    groupBy: groupCol,
    aggregate,
    groupCount: results.length,
    results: results.slice(0, limit ?? 20),
  }
}

function applySort(rows: DataRow[], sortBy: string): DataRow[] {
  const desc = sortBy.startsWith('-')
  const col = desc ? sortBy.slice(1) : sortBy
  return [...rows].sort((a, b) => {
    const va = a[col]
    const vb = b[col]
    if (va === null) return 1
    if (vb === null) return -1
    if (typeof va === 'number' && typeof vb === 'number') {
      return desc ? vb - va : va - vb
    }
    return desc ? String(vb).localeCompare(String(va)) : String(va).localeCompare(String(vb))
  })
}
