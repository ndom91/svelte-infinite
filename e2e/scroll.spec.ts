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

for (const horizontal of [false, true]) {
  const size = horizontal ? "width" : "height"
  test(`ignores cross-axis clipping but detects bounded ${size} before and after overflow`, async ({
    page
  }) => {
    await page.setContent(`
      <main>
        <section style="overflow-${horizontal ? "y" : "x"}: hidden; ${size}: max-content">
          <div style="${size}: 3000px"></div>
          <footer style="${size}: 10px"></footer>
        </section>
      </main>
    `)
    const roots = await page.evaluate(
      async ({ horizontal, size }) => {
        const { findScrollContainer }: typeof import("../src/lib/scroll") = await import(
          new URL("/scroll.js", location.href).href
        )
        const outer = document.querySelector("main")!
        const inner = document.querySelector("section")!
        const target = document.querySelector("footer")!
        const root = () => findScrollContainer(target, horizontal)?.tagName ?? "viewport"
        const viewport = root()
        outer.style.cssText = `overflow: auto; ${size}: 400px`
        const nested = root()
        inner.style.setProperty("max-" + size, "200px")
        const overflowing = root()
        inner.firstElementChild!.remove()
        return [viewport, nested, overflowing, root()]
      },
      { horizontal, size }
    )
    expect(roots).toEqual(["viewport", "MAIN", "SECTION", "SECTION"])
  })
}

for (const edge of ["top", "left"] as const) {
  for (const viewport of [true, false]) {
    test(`restores the ${edge} immediately with smooth scrolling on the ${viewport ? "document" : "element"}`, async ({
      page
    }) => {
      await page.setContent(`
        <!doctype html>
        <style>
          html, main { scroll-behavior: smooth; overflow-anchor: none }
          main {
            display: flex;
            flex-direction: ${edge === "top" ? "column" : "row"};
            ${viewport ? "" : "overflow: auto; height: 200px; width: 200px"}
          }
          article { flex: 0 0 100px; min-height: 10px }
        </style>
        <main><div></div>${"<article></article>".repeat(20)}</main>
      `)
      const drift = await page.evaluate(
        async ({ edge, viewport }) => {
          const { trackPosition }: typeof import("../src/lib/scroll") = await import(
            new URL("/scroll.js", location.href).href
          )
          const list = document.querySelector("main")!
          const target = list.firstElementChild!
          const row = list.querySelector("article")!
          const before = row.getBoundingClientRect()[edge]
          const position = trackPosition(target, viewport ? document : list, edge === "left")
          target.after(document.createElement("article"))
          position.stop()
          position.restore()
          return row.getBoundingClientRect()[edge] - before
        },
        { edge, viewport }
      )
      expect(drift).toBe(0)
    })
  }
}

for (const replace of [false, true]) {
  test(`keeps RTL cards in place on left prepends (replace rows: ${replace})`, async ({ page }) => {
    await page.setContent(`
      <style>
        main { width: 200px; overflow: auto; overflow-anchor: none }
        section { display: flex; flex-direction: row-reverse; width: max-content }
        article { width: 100px; height: 100px }
      </style>
      <main dir="rtl"><section><div></div>${"<article></article>".repeat(10)}</section></main>
    `)
    const drift = await page.evaluate(async (replace) => {
      const { trackPosition }: typeof import("../src/lib/scroll") = await import(
        new URL("/scroll.js", location.href).href
      )
      const root = document.querySelector("main")!
      const list = document.querySelector("section")!
      const row = list.querySelectorAll("article")[1]
      root.scrollLeft = -750
      const before = row.getBoundingClientRect().left
      const position = trackPosition(list.firstElementChild!, root, true)
      if (replace)
        list.replaceChildren(...Array.from(list.children, (node) => node.cloneNode(true)))
      list.firstElementChild!.after(document.createElement("article"))
      if (!replace) list.append(document.createElement("article"))
      position.stop()
      position.restore()
      return list.querySelectorAll("article")[2].getBoundingClientRect().left - before
    }, replace)
    expect(drift).toBe(0)
  })
}

for (const edge of ["top", "left"] as const) {
  test(`keeps a visible row at the ${edge} when its header disappears during a prepend`, async ({
    page
  }) => {
    await page.setContent(`
      <style>
        main, section { display: flex; flex-direction: ${edge === "top" ? "column" : "row"} }
        main { width: 200px; height: 200px; overflow: auto; overflow-anchor: none }
        section { flex: none }
        article { flex: 0 0 80px }
        header { width: 30px; height: 30px }
      </style>
      <main>
        <div></div>
        <section>${"<article><header></header></article>".repeat(10)}</section>
      </main>
    `)
    const drift = await page.evaluate(async (edge) => {
      const { trackPosition }: typeof import("../src/lib/scroll") = await import(
        new URL("/scroll.js", location.href).href
      )
      const root = document.querySelector("main")!
      const list = document.querySelector("section")!
      const row = list.querySelectorAll("article")[1]
      root[edge === "left" ? "scrollLeft" : "scrollTop"] = 90
      const before = row.getBoundingClientRect()[edge]
      const position = trackPosition(root.firstElementChild!, root, edge === "left")
      list.prepend(document.createElement("article"))
      row.firstElementChild!.remove()
      list.append(document.createElement("article"))
      position.stop()
      position.restore()
      return row.getBoundingClientRect()[edge] - before
    }, edge)
    expect(drift).toBe(0)
  })
}

test("uses the extent fallback when only the list wrapper survives", async ({ page }) => {
  await page.setContent(`
    <style>
      main { height: 200px; overflow: auto; overflow-anchor: none }
      article { height: 80px }
    </style>
    <main><div></div><section>${"<article></article>".repeat(10)}</section></main>
  `)
  const offset = await page.evaluate(async () => {
    const { trackPosition }: typeof import("../src/lib/scroll") = await import(
      new URL("/scroll.js", location.href).href
    )
    const root = document.querySelector("main")!
    const list = document.querySelector("section")!
    root.scrollTop = 90
    const position = trackPosition(root.firstElementChild!, root, false)
    list.replaceChildren(...Array.from({ length: 11 }, () => document.createElement("article")))
    position.stop()
    position.restore()
    return root.scrollTop
  })
  expect(offset).toBe(170)
})
