import { createRequire } from "node:module"
import { resolve } from "node:path"
import { build } from "rolldown"

// Use the compiler installed next to the entry, including in an isolated npm consumer.
export async function bundle(entry, { server = false, external = [], minify = false } = {}) {
  const input = resolve(entry)
  const { compile, compileModule } = createRequire(input)("svelte/compiler")
  const generate = server ? "server" : "client"
  const { output } = await build({
    input,
    platform: server ? "node" : "browser",
    resolve: { conditionNames: ["svelte", server ? "node" : "browser", "import"] },
    external,
    plugins: [
      {
        name: "compile-svelte",
        transform(source, filename) {
          if (filename.endsWith(".svelte")) {
            return compile(source, { filename, generate, css: "injected" }).js.code
          }
          if (filename.endsWith(".svelte.js")) {
            return compileModule(source, { filename, generate }).js.code
          }
        }
      }
    ],
    output: { format: "esm", minify },
    write: false
  })
  if (output.length !== 1 || output[0].type !== "chunk") throw new Error("Expected one JS bundle")
  return output[0].code
}
