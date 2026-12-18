import { appendFileSync } from "node:fs"
import { gzipSync } from "node:zlib"
import { bundle } from "./bundle.mjs"

const budget = 4.5 * 1024
const code = await bundle("dist/index.js", { minify: true, external: [/^svelte(\/|$)/] })
const gzipBytes = gzipSync(code, { level: 9 }).length
const summary = [
  "### Library bundle size",
  "",
  `- Minified — ${Buffer.byteLength(code)} bytes`,
  `- Gzipped — ${gzipBytes} of ${budget} bytes`,
  "",
  "Includes component styles and excludes the Svelte runtime.",
  ""
].join("\n")

console.log(summary)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary)
if (gzipBytes > budget)
  throw new Error(`Gzipped bundle exceeds the budget by ${gzipBytes - budget} bytes`)
