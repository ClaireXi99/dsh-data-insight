import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const tmpDir = mkdtempSync(join(tmpdir(), 'dsh-data-insight-test-'))

const csvContent = `name,age,city,salary
Alice,30,Beijing,50000
Bob,25,Shanghai,45000
Charlie,35,Beijing,80000
David,28,Guangzhou,42000
Eve,45,Shanghai,120000
Frank,22,Beijing,35000
Grace,38,Shenzhen,95000
Helen,null,Shanghai,55000
Ivan,31,Beijing,48000
Julia,29,Guangzhou,51000`

const csvPath = join(tmpDir, 'test.csv')
writeFileSync(csvPath, csvContent)

async function runTests() {
  let passed = 0
  let failed = 0

  // Test parser
  const { parseFile } = await import('../lib/tools/parser.js')
  const { headers, rows } = parseFile(csvPath)
  assert(headers.length === 4, `Expected 4 headers, got ${headers.length}`)
  assert(rows.length === 10, `Expected 10 rows, got ${rows.length}`)
  assert(rows[0].name === 'Alice', `First row name should be Alice`)
  assert(rows[0].age === 30, `Alice age should be 30`)
  passed += 3

  // Test profile
  const { profileData } = await import('../lib/tools/profile.js')
  const profile = await profileData(csvPath, 10000)
  assert(profile.shape.rows === 10, `Profile rows should be 10`)
  assert(profile.shape.columns === 4, `Profile columns should be 4`)
  const ageCol = profile.columns.find(c => c.name === 'age')
  assert(ageCol?.type === 'numeric', `age should be numeric`)
  assert(ageCol?.missing === 1, `age should have 1 missing`)
  passed += 4

  // Test anomalies
  const { detectAnomalies } = await import('../lib/tools/anomalies.js')
  const anomalies = await detectAnomalies(csvPath, 'salary', 'iqr', 1.5)
  assert(anomalies.column === 'salary', `Should detect on salary column`)
  assert(anomalies.totalRows === 10, `Should have 10 data points`)
  assert(typeof anomalies.bounds.lower === 'number', `Should have lower bound`)
  passed += 3

  // Test summarize
  const { summarizeData } = await import('../lib/tools/summarize.js')
  const summary = await summarizeData(csvPath)
  assert(summary.shape.rows === 10, `Summary rows should be 10`)
  assert(summary.columns.length === 4, `Summary should cover 4 columns`)
  assert(summary.suggestions.length > 0, `Should have suggestions`)
  passed += 3

  // Test query
  const { queryData } = await import('../lib/tools/query.js')
  const q1 = await queryData(csvPath, { filter: 'city == Beijing', limit: 20 })
  assert(q1.totalMatched === 4, `Should find 4 Beijing rows, got ${q1.totalMatched}`)

  const q2 = await queryData(csvPath, { groupBy: 'city', aggregate: 'mean:salary', limit: 20 })
  assert(q2.groupCount === 4, `Should have 4 city groups, got ${q2.groupCount}`)
  passed += 2

  console.log(`\n✓ All ${passed} tests passed`)
  rmSync(tmpDir, { recursive: true })

  function assert(cond, msg) {
    if (!cond) {
      failed++
      console.error(`✗ FAIL: ${msg}`)
      throw new Error(msg)
    }
  }
}

runTests().catch(e => {
  console.error('Test failed:', e.message)
  rmSync(tmpDir, { recursive: true, force: true })
  process.exit(1)
})
