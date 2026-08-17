import { parseFile } from './parser.js'

interface AnomalyResult {
  column: string
  method: string
  threshold: number
  totalRows: number
  anomalyCount: number
  anomalyPct: string
  bounds: { lower: number; upper: number }
  anomalies: { row: number; value: number }[]
}

export async function detectAnomalies(
  path: string,
  column: string,
  method: string,
  threshold?: number,
): Promise<AnomalyResult> {
  const { rows } = parseFile(path)

  const values: { idx: number; val: number }[] = []
  for (let i = 0; i < rows.length; i++) {
    const v = rows[i][column]
    if (typeof v === 'number' && !isNaN(v)) {
      values.push({ idx: i + 1, val: v })
    }
  }

  if (values.length === 0) {
    throw new Error(`Column "${column}" has no numeric values`)
  }

  const nums = values.map(v => v.val)

  if (method === 'zscore') {
    return zscoreDetect(column, values, nums, threshold ?? 3)
  }
  return iqrDetect(column, values, nums, threshold ?? 1.5)
}

function iqrDetect(
  column: string,
  values: { idx: number; val: number }[],
  nums: number[],
  multiplier: number,
): AnomalyResult {
  const sorted = [...nums].sort((a, b) => a - b)
  const q1 = percentile(sorted, 25)
  const q3 = percentile(sorted, 75)
  const iqr = q3 - q1
  const lower = q1 - multiplier * iqr
  const upper = q3 + multiplier * iqr

  const anomalies = values
    .filter(v => v.val < lower || v.val > upper)
    .map(v => ({ row: v.idx, value: v.val }))

  return {
    column,
    method: 'iqr',
    threshold: multiplier,
    totalRows: values.length,
    anomalyCount: anomalies.length,
    anomalyPct: ((anomalies.length / values.length) * 100).toFixed(2) + '%',
    bounds: { lower: round(lower), upper: round(upper) },
    anomalies: anomalies.slice(0, 50),
  }
}

function zscoreDetect(
  column: string,
  values: { idx: number; val: number }[],
  nums: number[],
  cutoff: number,
): AnomalyResult {
  const mean = nums.reduce((s, n) => s + n, 0) / nums.length
  const stdDev = Math.sqrt(nums.reduce((s, n) => s + (n - mean) ** 2, 0) / nums.length)

  if (stdDev === 0) {
    return {
      column,
      method: 'zscore',
      threshold: cutoff,
      totalRows: values.length,
      anomalyCount: 0,
      anomalyPct: '0%',
      bounds: { lower: mean, upper: mean },
      anomalies: [],
    }
  }

  const lower = mean - cutoff * stdDev
  const upper = mean + cutoff * stdDev

  const anomalies = values
    .filter(v => Math.abs((v.val - mean) / stdDev) > cutoff)
    .map(v => ({ row: v.idx, value: v.val }))

  return {
    column,
    method: 'zscore',
    threshold: cutoff,
    totalRows: values.length,
    anomalyCount: anomalies.length,
    anomalyPct: ((anomalies.length / values.length) * 100).toFixed(2) + '%',
    bounds: { lower: round(lower), upper: round(upper) },
    anomalies: anomalies.slice(0, 50),
  }
}

function percentile(sorted: number[], p: number): number {
  const idx = (p / 100) * (sorted.length - 1)
  const lower = Math.floor(idx)
  const upper = Math.ceil(idx)
  if (lower === upper) return sorted[lower]
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (idx - lower)
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000
}
