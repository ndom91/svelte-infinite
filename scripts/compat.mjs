import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { chromium } from "@playwright/test"
import { bundle } from "./bundle.mjs"
import pkg from "../package.json" with { type: "json" }

const root = mkdtempSync(join(tmpdir(), "svelte-infinite-"))
const minimum = pkg.peerDependencies.svelte.replace(/^\^/, "")

async function check(version, tarball) {
  const cwd = join(root, version)
  cpSync("scripts/consumer", cwd, { recursive: true })
  const manifest = join(cwd, "package.json")
  writeFileSync(manifest, JSON.stringify({ private: true, type: "module" }))
  execFileSync(
    "npm",
    [
      "install",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      "--prefer-online",
      tarball,
      `svelte@${version}`
    ],
    { cwd, stdio: "inherit" }
  )
  const installed = createRequire(manifest)("svelte/package.json").version
  if (version.includes(".")) assert.equal(installed, version)
  console.log(`Testing svelte-infinite with Svelte ${installed}`)
  execFileSync(
    process.execPath,
    [
      resolve("node_modules/typescript/bin/tsc"),
      "--strict",
      "--noEmit",
      "--module",
      "esnext",
      "--moduleResolution",
      "bundler",
      "--target",
      "es2022",
      "props.ts"
    ],
    { cwd, stdio: "inherit" }
  )

  const server = await bundle(join(cwd, "server.js"), { server: true, external: [/^svelte(\/|$)/] })
  const file = join(cwd, "render.mjs")
  writeFileSync(file, server)
  const { body } = await import(pathToFileURL(file).href)
  assert.match(body, /Load more/)
  const client = await bundle(join(cwd, "client.js"))
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    const errors = []
    page.on("pageerror", (error) => errors.push(error.message))
    await page.setContent(`<!doctype html><body>${body}</body>`)
    await page.addScriptTag({ type: "module", content: client })
    await page.getByText("No more data").waitFor()
    assert.equal(await page.locator("p").innerText(), "Rows loaded: 1")
    await page.getByRole("button", { name: "Load more" }).click()
    await page.getByRole("button", { name: "Try again" }).click()
    await page.getByText("Finished").waitFor()
    assert.deepEqual(errors, [])
    console.log(`Svelte ${installed} passed types, SSR, hydration, automatic loading and retry`)
  } finally {
    await browser.close()
  }
}

try {
  const tarball = process.argv[2]
    ? resolve(process.argv[2])
    : join(
        root,
        execFileSync("npm", ["pack", "--silent", "--ignore-scripts", "--pack-destination", root], {
          encoding: "utf8"
        }).trim()
      )
  // Resolve the newest supported Svelte in CI. Locally, respect npm's release-age policy.
  const major = minimum.split(".")[0]
  await check(minimum, tarball)
  await check(major, tarball)
} finally {
  rmSync(root, { recursive: true, force: true })
}
