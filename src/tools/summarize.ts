import { parseFile } from './parser.js'

export async function summarizeData(path: string) {
  const { headers, rows } = parseFile(path, 10000)

  const shape = { rows: rows.length, columns: headers.length }

  const columnSummaries = headers.map(header => {
    const values = rows.map(r => r[header])
    const nonNull = values.filter(v => v !== null)
    const missing = values.length - nonNull.length
    const missingPct = (missing / values.length) * 100
    const unique = new Set(nonNull.map(String)).size
    const isNumeric = nonNull.length > 0 && nonNull.every(v => typeof v === 'number')

    const summary: Record<string, unknown> = {
      name: header,
      type: isNumeric ? 'numeric' : 'categorical',
      missing: missingPct > 0 ? `${missingPct.toFixed(1)}%` : 'none',
      unique,
    }

    if (isNumeric) {
      const nums = nonNull as number[]
      summary.range = `${Math.min(...nums)} ~ ${Math.max(...nums)}`
      summary.mean = round(nums.reduce((s, n) => s + n, 0) / nums.length)
    } else if (unique <= 20) {
      const freq = new Map<string, number>()
      for (const v of nonNull) freq.set(String(v), (freq.get(String(v)) ?? 0) + 1)
      summary.topCategories = [...freq.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([v, c]) => `${v} (${c})`)
    }

    return summary
  })

  const qualityIssues: string[] = []
  for (const col of columnSummaries) {
    const pct = parseFloat(col.missing as string)
    if (!isNaN(pct) && pct > 20) {
      qualityIssues.push(`Column "${col.name}" has ${col.missing} missing values`)
    }
    if (col.unique === 1) {
      qualityIssues.push(`Column "${col.name}" is constant (only 1 unique value)`)
    }
  }
  if (rows.length === 0) qualityIssues.push('File is empty')

  const suggestions: string[] = []
  const numericCols = columnSummaries.filter(c => c.type === 'numeric')
  const categoricalCols = columnSummaries.filter(c => c.type === 'categorical')

  if (numericCols.length > 0) {
    suggestions.push(`Run detect_anomalies on numeric columns (${numericCols.map(c => c.name).join(', ')}) to find outliers`)
  }
  if (categoricalCols.length > 0 && numericCols.length > 0) {
    suggestions.push(`Use query_data with group_by on categorical columns to compare numeric distributions`)
  }
  if (qualityIssues.length > 0) {
    suggestions.push('Address data quality issues before analysis')
  }

  return {
    file: path,
    shape,
    columns: columnSummaries,
    qualityIssues: qualityIssues.length > 0 ? qualityIssues : ['No major issues detected'],
    suggestions,
  }
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000
}
