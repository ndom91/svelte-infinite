import { expect, test } from "@playwright/test"

// Exercise the packaged scroll helper in layouts that aren't part of the demo.
test.beforeEach(async ({ page }) => {
  await page.route("/scroll.js", (route) => route.fulfill({ path: "dist/scroll.js" }))
  await page.route("/", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html>" })
  )
  await page.goto("/")
})

for (const edge of ["top", "left"] as const) {
  for (const layout of ["contents", "sticky", "fixed"]) {
    test(`keeps the same row at the ${edge} with ${layout} and a concurrent append`, async ({
      page
    }) => {
      await page.setContent(`
        <style>
          main, section { display: flex; flex-direction: ${edge === "top" ? "column" : "row"} }
          main { width: 200px; height: 200px; overflow: auto; overflow-anchor: none }
          section { flex: none; ${layout === "contents" ? "display: contents" : ""} }
          header { position: ${layout === "contents" ? "static" : layout}; ${edge}: 0; flex: none; width: 20px; height: 20px }
          article { flex: 0 0 40px }
        </style>
        <main>
          <div></div>
          <section><header></header>${"<article></article>".repeat(20)}</section>
        </main>
      `)
      const drift = await page.evaluate(async (edge) => {
        const { trackPosition }: typeof import("../src/lib/scroll") = await import(
          new URL("/scroll.js", location.href).href
        )
        const root = document.querySelector("main")!
        const group = document.querySelector("section")!
        const row = group.querySelectorAll("article")[5]
        const horizontal = edge === "left"
        root[horizontal ? "scrollLeft" : "scrollTop"] = 150
        const before = row.getBoundingClientRect()[edge]
        const position = trackPosition(root.firstElementChild!, root, horizontal)
        group.insertAdjacentHTML("beforebegin", '<div style="flex: 0 0 100px"></div>')
        group.insertAdjacentHTML("afterend", '<div style="flex: 0 0 60px"></div>')
        position.restore()
        position.stop()
        return row.getBoundingClientRect()[edge] - before
      }, edge)
      expect(drift).toBe(0)
    })
  }
}
