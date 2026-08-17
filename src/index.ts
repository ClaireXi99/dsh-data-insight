import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { profileData } from './tools/profile.js'
import { detectAnomalies } from './tools/anomalies.js'
import { summarizeData } from './tools/summarize.js'
import { queryData } from './tools/query.js'

export const name = 'dsh-data-insight'
export const inject = ['tools']

export function apply(ctx: Context) {
  ctx.tools.register(defineTool({
    name: 'profile_data',
    description: 'Profile a data file (CSV, TSV, or JSON). Returns column types, missing values, basic statistics, and value distributions for each column.',
    parameters: {
      path: { type: 'string', required: true, description: 'Path to the data file (CSV, TSV, or JSON)' },
      sample_size: { type: 'number', required: false, description: 'Max rows to analyze (default: 10000)' },
    },
    output: {
      schema: { type: 'object' },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    async execute(args) {
      return profileData(args.path, args.sample_size ?? 10000)
    },
  }))

  ctx.tools.register(defineTool({
    name: 'detect_anomalies',
    description: 'Detect anomalies and outliers in a numeric column of a data file using IQR and z-score methods.',
    parameters: {
      path: { type: 'string', required: true, description: 'Path to the data file' },
      column: { type: 'string', required: true, description: 'Column name to analyze' },
      method: { type: 'string', required: false, description: 'Detection method: "iqr" (default) or "zscore"' },
      threshold: { type: 'number', required: false, description: 'Sensitivity threshold (IQR multiplier or z-score cutoff, default: 1.5 for IQR, 3 for zscore)' },
    },
    output: {
      schema: { type: 'object' },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    async execute(args) {
      return detectAnomalies(args.path, args.column, args.method ?? 'iqr', args.threshold)
    },
  }))

  ctx.tools.register(defineTool({
    name: 'summarize_data',
    description: 'Generate a structured summary of a data file: shape, column overview, key statistics, data quality issues, and suggested next steps.',
    parameters: {
      path: { type: 'string', required: true, description: 'Path to the data file' },
    },
    output: {
      schema: { type: 'object' },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    async execute(args) {
      return summarizeData(args.path)
    },
  }))

  ctx.tools.register(defineTool({
    name: 'query_data',
    description: 'Run a filter/aggregation query on a data file. Supports filtering rows by conditions and grouping with aggregations (count, sum, mean, min, max).',
    parameters: {
      path: { type: 'string', required: true, description: 'Path to the data file' },
      filter: { type: 'string', required: false, description: 'Filter expression, e.g. "age > 30 AND city == Beijing"' },
      group_by: { type: 'string', required: false, description: 'Column name to group by' },
      aggregate: { type: 'string', required: false, description: 'Aggregation: "count", "sum:col", "mean:col", "min:col", "max:col"' },
      sort_by: { type: 'string', required: false, description: 'Column to sort results by (prefix with - for descending)' },
      limit: { type: 'number', required: false, description: 'Max rows to return (default: 20)' },
    },
    output: {
      schema: { type: 'object' },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    async execute(args) {
      return queryData(args.path, {
        filter: args.filter,
        groupBy: args.group_by,
        aggregate: args.aggregate,
        sortBy: args.sort_by,
        limit: args.limit ?? 20,
      })
    },
  }))
}
