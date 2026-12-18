import { expect, it, vi } from "vitest"
import { flushSync } from "svelte"
import { Observer } from "../test/observer"
import { renderLoader } from "../test/loader.svelte.js"

it.each(["left", "right"] as const)(
  "loads from the %s edge of a horizontal scroller",
  async (direction) => {
    const root = document.createElement("section")
    root.style.overflowX = "auto"
    root.scrollLeft = 30
    root.scrollTop = 90
    document.body.append(root)
    const width = vi.spyOn(root, "scrollWidth", "get").mockReturnValue(800)
    const { triggerLoad } = renderLoader({ direction }, root)
    try {
      const observer = Observer.current
      const wrapper = root.querySelector(".infinite-loader-wrapper.infinite-loader--horizontal")!
      const left = direction === "left"
      expect(observer.options.root).toBe(root)
      expect(observer.options.rootMargin).toBe(left ? "0px 0px 0px 200px" : "0px 200px 0px 0px")
      expect(observer.observe).toHaveBeenCalledWith(
        left ? wrapper.firstElementChild : wrapper.lastElementChild
      )
      triggerLoad.mockImplementationOnce(async () => {
        width.mockReturnValue(1000)
      })
      observer.intersect()
      await vi.waitFor(() => expect(Observer.current).not.toBe(observer))
      expect(root.scrollLeft).toBe(left ? 230 : 30)
      expect(root.scrollTop).toBe(90)
    } finally {
      root.remove()
    }
  }
)

it("preserves a visible card on left loads with concurrent appends", async () => {
  const root = document.createElement("div")
  vi.spyOn(root, "clientWidth", "get").mockReturnValue(300)
  const width = vi.spyOn(root, "scrollWidth", "get").mockReturnValue(600)
  const { triggerLoad } = renderLoader({
    direction: "left",
    intersectionOptions: { root, rootMargin: "50px" }
  })
  expect(Observer.current.options.rootMargin).toBe("50px")
  const card = document.querySelector(".infinite-loader-wrapper > span")!
  const rect = vi.spyOn(card, "getBoundingClientRect").mockReturnValue(new DOMRect(30, 0, 100, 50))
  triggerLoad.mockImplementationOnce(async () => {
    rect.mockReturnValue(new DOMRect(180, 0, 100, 50))
    width.mockReturnValue(950)
  })
  Observer.current.intersect()
  await vi.waitFor(() => expect(root.scrollLeft).toBe(150))
})

it("uses the nearest scroll container to observe and preserve top position", async () => {
  const outer = document.createElement("section")
  outer.style.overflowY = "scroll"
  const inner = document.createElement("div")
  inner.style.overflow = "auto"
  outer.append(inner)
  document.body.append(outer)
  const height = vi.spyOn(inner, "scrollHeight", "get").mockReturnValue(800)
  const { triggerLoad } = renderLoader({ direction: "top" }, inner)
  try {
    expect(Observer.current.options.root).toBe(inner)
    triggerLoad.mockImplementationOnce(async () => {
      height.mockReturnValue(1000)
    })
    Observer.current.intersect()
    await vi.waitFor(() => expect(inner.scrollTop).toBe(200))
    expect(outer.scrollTop).toBe(0)
  } finally {
    outer.remove()
  }
})

it("respects explicit roots including null and detects the root for standalone loaders", async () => {
  const parent = document.createElement("div")
  parent.style.overflowY = "auto"
  document.body.append(parent)
  try {
    for (const root of [undefined, document.body, null]) {
      const { destroy } = renderLoader(
        { children: undefined, intersectionOptions: { root } },
        parent
      )
      expect(Observer.current.options.root).toBe(root === undefined ? parent : root)
      await destroy()
    }
  } finally {
    parent.remove()
  }
})

it.each([false, true])("preserves the top position with browser anchoring %s", async (anchored) => {
  const root = document.createElement("div")
  let height = 800
  Object.defineProperty(root, "scrollHeight", { get: () => height })
  root.scrollTop = 40
  const { triggerLoad } = renderLoader({
    direction: "top",
    intersectionOptions: { root }
  })
  const observer = Observer.current
  const wrapper = document.querySelector(".infinite-loader-wrapper")!
  expect(observer.observe).toHaveBeenCalledWith(wrapper.firstElementChild)
  expect(observer.options.rootMargin).toBe("200px 0px 0px 0px")
  triggerLoad.mockImplementationOnce(async () => {
    height += 300
    if (anchored) root.scrollTop += 300
  })
  observer.intersect()
  await vi.waitFor(() => expect(Observer.current).not.toBe(observer))
  expect(root.scrollTop).toBe(340)
})

it.each([false, true])(
  "ignores live appends while prepending (standalone %s)",
  async (standalone) => {
    const root = document.createElement("div")
    const height = vi.spyOn(root, "scrollHeight", "get").mockReturnValue(800)
    vi.spyOn(root, "clientHeight", "get").mockReturnValue(400)
    root.scrollTop = 100
    const { triggerLoad } = renderLoader({
      direction: "top",
      intersectionOptions: { root },
      ...(standalone && { children: undefined })
    })
    const target = document.querySelector(".infinite-intersection-target")!
    const list = document.createElement("ul")
    const row = document.createElement("li")
    list.append(row)
    target.after(list)
    let offset = 120
    vi.spyOn(list, "getBoundingClientRect").mockImplementation(() => new DOMRect(0, -50, 200, 600))
    vi.spyOn(row, "getBoundingClientRect").mockImplementation(
      () => new DOMRect(0, offset - root.scrollTop, 200, 60)
    )
    triggerLoad.mockImplementationOnce(async () => {
      offset += 300
      height.mockReturnValue(1300) // 300 above the row, 200 below it
    })
    const observer = Observer.current
    observer.intersect()
    await vi.waitFor(() => expect(Observer.current).not.toBe(observer))
    list.remove()

    expect(root.scrollTop).toBe(400)
  }
)

it("accounts for scrolling during a top load and stops tracking after it settles", async () => {
  const root = document.createElement("div")
  const height = vi.spyOn(root, "scrollHeight", "get").mockReturnValue(800)
  const remove = vi.spyOn(root, "removeEventListener")
  const { triggerLoad } = renderLoader({
    direction: "top",
    intersectionOptions: { root }
  })
  triggerLoad.mockImplementationOnce(async () => {
    root.scrollTop = 90
    root.dispatchEvent(new Event("scroll"))
    height.mockReturnValue(1000)
  })
  Observer.current.intersect()
  await vi.waitFor(() => expect(root.scrollTop).toBe(290))
  expect(remove).toHaveBeenCalledWith("scroll", expect.any(Function))
})

it("preserves the document position on a final prepend and respects custom margins", async () => {
  const root = document.documentElement
  const height = vi.spyOn(root, "scrollHeight", "get").mockReturnValue(800)
  const { triggerLoad, loaderState } = renderLoader({
    direction: "top",
    intersectionOptions: { rootMargin: "50px" }
  })
  expect(Observer.current.options.rootMargin).toBe("50px")
  triggerLoad.mockImplementationOnce(async () => {
    height.mockReturnValue(1000)
    loaderState.loaded()
    loaderState.complete()
  })
  Observer.current.intersect()
  await vi.waitFor(() => expect(root.scrollTop).toBe(200))
  root.scrollTop = 0
})

it.each([
  ["top", "500px 0px 0px 0px"],
  ["right", "0px 500px 0px 0px"],
  ["bottom", "0px 0px 500px 0px"],
  ["left", "0px 0px 0px 500px"]
] as const)("applies distance to the %s edge only", (direction, expected) => {
  renderLoader({ direction, distance: 500 })
  expect(Observer.current.options.rootMargin).toBe(expected)
})

it("updates the observer for direction and distance, preserving explicit options", () => {
  const { props } = renderLoader({ distance: 0, direction: "top" })
  const initial = Observer.current
  expect(initial.options.rootMargin).toBe("0px 0px 0px 0px")
  props.distance = 100
  flushSync()
  expect(initial.disconnect).toHaveBeenCalledOnce()
  expect(Observer.current.options.rootMargin).toBe("100px 0px 0px 0px")
  props.direction = "left"
  flushSync()
  expect(Observer.current.options.rootMargin).toBe("0px 0px 0px 100px")
  props.intersectionOptions = { rootMargin: "10% 5px", threshold: 0.5 }
  flushSync()
  expect(Observer.current.options).toMatchObject({ rootMargin: "10% 5px", threshold: 0.5 })
})

it.each([-1, Infinity, NaN])("falls back to the default for invalid distance %s", (distance) => {
  renderLoader({ distance })
  expect(Observer.current.options.rootMargin).toBe("0px 0px 200px 0px")
})
