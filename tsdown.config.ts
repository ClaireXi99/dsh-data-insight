import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: ['src/**/*.ts'],
  format: 'esm',
  dts: true,
  clean: true,
  outDir: 'lib',
  bundle: false,
  external: ['@deepseek-ai/cordis', '@deepseek-ai/dsh-tools'],
})
