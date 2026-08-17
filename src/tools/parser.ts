import { readFileSync } from 'node:fs'
import { extname } from 'node:path'

export interface DataRow {
  [key: string]: string | number | boolean | null
}

export function parseFile(path: string, sampleSize?: number): { headers: string[]; rows: DataRow[] } {
  const ext = extname(path).toLowerCase()
  const content = readFileSync(path, 'utf-8')

  if (ext === '.json') {
    return parseJSON(content, sampleSize)
  }
  const delimiter = ext === '.tsv' ? '\t' : ','
  return parseCSV(content, delimiter, sampleSize)
}

function parseCSV(content: string, delimiter: string, sampleSize?: number): { headers: string[]; rows: DataRow[] } {
  const lines = content.split(/\r?\n/).filter(l => l.trim())
  if (lines.length === 0) return { headers: [], rows: [] }

  const headers = parseLine(lines[0], delimiter)
  const maxRows = sampleSize ? Math.min(lines.length - 1, sampleSize) : lines.length - 1
  const rows: DataRow[] = []

  for (let i = 1; i <= maxRows; i++) {
    const values = parseLine(lines[i], delimiter)
    const row: DataRow = {}
    for (let j = 0; j < headers.length; j++) {
      row[headers[j]] = coerce(values[j] ?? '')
    }
    rows.push(row)
  }

  return { headers, rows }
}

function parseLine(line: string, delimiter: string): string[] {
  const fields: string[] = []
  let current = ''
  let inQuotes = false

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === delimiter && !inQuotes) {
      fields.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  fields.push(current.trim())
  return fields
}

function parseJSON(content: string, sampleSize?: number): { headers: string[]; rows: DataRow[] } {
  const data = JSON.parse(content)
  const arr: Record<string, unknown>[] = Array.isArray(data) ? data : data.data ?? data.results ?? [data]
  const sliced = sampleSize ? arr.slice(0, sampleSize) : arr
  const headerSet = new Set<string>()
  for (const item of sliced) {
    for (const key of Object.keys(item)) headerSet.add(key)
  }
  const headers = [...headerSet]
  const rows: DataRow[] = sliced.map(item => {
    const row: DataRow = {}
    for (const h of headers) {
      const v = item[h]
      row[h] = v === undefined || v === null ? null : typeof v === 'object' ? JSON.stringify(v) : v as string | number | boolean
    }
    return row
  })
  return { headers, rows }
}

function coerce(value: string): string | number | boolean | null {
  if (value === '' || value.toLowerCase() === 'null' || value.toLowerCase() === 'na' || value.toLowerCase() === 'n/a') return null
  if (value.toLowerCase() === 'true') return true
  if (value.toLowerCase() === 'false') return false
  const num = Number(value)
  if (!isNaN(num) && value.trim() !== '') return num
  return value
}
