import { parseFile, type DataRow } from './parser.js'

interface ColumnProfile {
  name: string
  type: 'numeric' | 'string' | 'boolean' | 'mixed'
  total: number
  missing: number
  missingPct: string
  unique: number
  stats?: {
    min: number
    max: number
    mean: number
    median: number
    stdDev: number
    p25: number
    p75: number
  }
  topValues?: { value: string; count: number }[]
}

export async function profileData(path: string, sampleSize: number) {
  const { headers, rows } = parseFile(path, sampleSize)

  const columns: ColumnProfile[] = headers.map(header => {
    const values = rows.map(r => r[header])
    return profileColumn(header, values)
  })

  return {
    file: path,
    shape: { rows: rows.length, columns: headers.length },
    columns,
  }
}

function profileColumn(name: string, values: (string | number | boolean | null)[]): ColumnProfile {
  const total = values.length
  const nonNull = values.filter(v => v !== null)
  const missing = total - nonNull.length
  const unique = new Set(nonNull.map(String)).size
  const type = inferType(nonNull)

  const profile: ColumnProfile = {
    name,
    type,
    total,
    missing,
    missingPct: ((missing / total) * 100).toFixed(1) + '%',
    unique,
  }

  if (type === 'numeric') {
    const nums = nonNull.filter(v => typeof v === 'number') as number[]
    if (nums.length > 0) {
      nums.sort((a, b) => a - b)
      const mean = nums.reduce((s, n) => s + n, 0) / nums.length
      const variance = nums.reduce((s, n) => s + (n - mean) ** 2, 0) / nums.length
      profile.stats = {
        min: nums[0],
        max: nums[nums.length - 1],
        mean: round(mean),
        median: round(percentile(nums, 50)),
        stdDev: round(Math.sqrt(variance)),
        p25: round(percentile(nums, 25)),
        p75: round(percentile(nums, 75)),
      }
    }
  } else if (type === 'string' || type === 'mixed') {
    const freq = new Map<string, number>()
    for (const v of nonNull) {
      const key = String(v)
      freq.set(key, (freq.get(key) ?? 0) + 1)
    }
    profile.topValues = [...freq.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([value, count]) => ({ value, count }))
  }

  return profile
}

function inferType(values: (string | number | boolean | null)[]): 'numeric' | 'string' | 'boolean' | 'mixed' {
  if (values.length === 0) return 'string'
  const types = new Set(values.map(v => typeof v))
  if (types.size === 1) {
    if (types.has('number')) return 'numeric'
    if (types.has('boolean')) return 'boolean'
    return 'string'
  }
  if (types.has('number') && types.size <= 2) return 'numeric'
  return 'mixed'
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
