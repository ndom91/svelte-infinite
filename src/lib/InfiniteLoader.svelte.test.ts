import { expect, it, vi } from "vitest"
import { createRawSnippet, flushSync, tick } from "svelte"
import { LoaderState } from "./index.js"
import { Observer } from "../test/observer"
import { renderLoader } from "../test/loader.svelte.js"

it("keeps a private controller across pages and isolates it from other loaders", async () => {
  const first = renderLoader({ loaderState: undefined })
  const second = renderLoader({ loaderState: undefined })
  const [a, b] = document.querySelectorAll(".infinite-intersection-target")
  Observer.forTarget(a).intersect()
  await tick()
  const state = first.loaderState
  expect(state).toBeInstanceOf(LoaderState)
  expect(state.isFirstLoad).toBe(false)
  first.triggerLoad.mockImplementationOnce(async (controller) => controller.complete())
  Observer.forTarget(a).intersect()
  await tick()
  expect(first.triggerLoad.mock.calls[1][0]).toBe(state)
  expect(document.body.textContent).toContain("No more data")
  expect(second.triggerLoad).not.toHaveBeenCalled()
  Observer.forTarget(b).intersect()
  await tick()
  expect(second.triggerLoad.mock.calls[0][0]).not.toBe(state)
})

it("counts preloaded rows for the initial query only", async () => {
  const { triggerLoad } = renderLoader({ loaderState: undefined, initiallyLoaded: true })
  triggerLoad.mockImplementation(async (state) => state.complete())
  Observer.current.intersect()
  await tick()
  expect(document.body.textContent).toContain("No more data")
  triggerLoad.mock.calls[0][0].reset()
  flushSync()
  Observer.current.intersect()
  await tick()
  expect(document.body.textContent).toContain("No results")
})

it("passes the supplied controller to the callback", async () => {
  const { loaderState, triggerLoad } = renderLoader()
  Observer.current.intersect()
  await tick()
  expect(triggerLoad.mock.calls[0][0]).toBe(loaderState)
})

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

it("keeps the built-in styles enabled by default with a custom wrapper class", async () => {
  renderLoader({ class: "feed" })
  const wrapper = document.querySelector(".infinite-loader-wrapper.feed")!
  expect(wrapper.classList.contains("infinite-loader--unstyled")).toBe(false)
  expect(wrapper.lastElementChild).toBe(Observer.current.observe.mock.calls[0][0])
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

it("aborts pending work on unmount without marking the page loaded", async () => {
  const root = document.createElement("div")
  const remove = vi.spyOn(root, "removeEventListener")
  const { destroy, triggerLoad, loaderState } = renderLoader({
    direction: "top",
    intersectionOptions: { root }
  })
  const request = Promise.withResolvers<void>()
  triggerLoad.mockReturnValueOnce(request.promise)
  Observer.current.intersect()
  await destroy()
  expect(triggerLoad.mock.calls[0][1].aborted).toBe(true)
  expect(loaderState.isFirstLoad).toBe(true)
  expect(remove).toHaveBeenCalledWith("scroll", expect.any(Function))
  vi.spyOn(root, "scrollHeight", "get").mockReturnValue(200)
  request.resolve()
  await tick()
  expect(root.scrollTop).toBe(0)
  expect(loaderState.status).toBe("READY")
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

it("keeps the target and loading behavior in unstyled mode", async () => {
  const { triggerLoad } = renderLoader({ unstyled: true, class: "feed compact" })
  const wrapper = document.querySelector(
    ".infinite-loader-wrapper.infinite-loader--unstyled.feed.compact"
  )!
  const target = wrapper.querySelector(".infinite-intersection-target")!
  expect(Observer.current.observe).toHaveBeenCalledWith(target)
  Observer.current.intersect()
  flushSync()
  expect(triggerLoad).toHaveBeenCalledOnce()
  expect(target.getAttribute("aria-busy")).toBe("true")
  expect(target.querySelector(".infinite-spinner")).toBeNull()
  expect(target.textContent).toContain("Loading")
  await tick()
  expect(target.getAttribute("aria-busy")).toBe("false")
})

it.each([false, true])(
  "renders only the target without children (unstyled %s)",
  async (unstyled) => {
    const { loaderState, triggerLoad } = renderLoader({
      children: undefined,
      unstyled,
      class: "feed compact",
      loading: createRawSnippet(() => ({ render: () => "<span>Fetching</span>" }))
    })
    expect(document.querySelector(".infinite-loader-wrapper")).toBeNull()
    const target = document.querySelector("body > .infinite-intersection-target.feed.compact")!
    expect(target.classList.contains("infinite-loader--unstyled")).toBe(unstyled)
    expect(Observer.current.observe).toHaveBeenCalledWith(target)
    const request = Promise.withResolvers<void>()
    triggerLoad.mockReturnValueOnce(request.promise)
    Observer.current.intersect()
    flushSync()
    expect(target.textContent).toContain("Fetching")
    expect(target.querySelector(".infinite-spinner")).toBeNull()
    loaderState.error()
    request.resolve()
    await tick()
    triggerLoad.mockImplementationOnce(async () => loaderState.complete())
    target.querySelector("button")!.click()
    await tick()
    expect(triggerLoad).toHaveBeenCalledTimes(2)
    expect(target.textContent).toContain("No results")
  }
)

it("waits for the pending load and rechecks the target even when it stayed visible", async () => {
  const { triggerLoad, destroy } = renderLoader()
  const observer = Observer.current
  expect(observer.options.rootMargin).toBe("0px 0px 200px 0px")
  expect(observer.options.root).toBeNull()
  observer.intersect(true, false)
  expect(triggerLoad).not.toHaveBeenCalled()

  observer.intersect(false, true)
  observer.intersect()
  flushSync()
  expect(triggerLoad).toHaveBeenCalledTimes(1)
  expect(document.querySelector('[aria-busy="true"]')?.textContent).toContain("Loading")
  expect(document.querySelector(".infinite-spinner")?.getAttribute("aria-hidden")).toBe("true")
  expect(observer.disconnect).toHaveBeenCalledOnce()
  await tick()
  expect(Observer.current).not.toBe(observer)
  observer.intersect()
  expect(triggerLoad).toHaveBeenCalledTimes(1)
  Observer.current.intersect()
  await tick()
  expect(triggerLoad).toHaveBeenCalledTimes(2)
  await destroy()
  expect(Observer.current.disconnect).toHaveBeenCalledOnce()
})

it.each(["top", "bottom"] as const)(
  "fills a short list from the %s without scrolling",
  async (direction) => {
    let pages = 0
    // Browsers report the initial intersection each time a target is observed.
    const observe = vi.fn(function (this: Observer) {
      queueMicrotask(() => this.intersect(pages < 3))
    })
    vi.stubGlobal(
      "IntersectionObserver",
      class extends Observer {
        observe = observe
      }
    )
    const { loaderState, triggerLoad } = renderLoader({ direction })
    triggerLoad.mockImplementation(async () => {
      pages++
      loaderState.loaded()
    })
    await vi.waitFor(() => expect(observe).toHaveBeenCalledTimes(4))
    expect(pages).toBe(3)

    const observer = Observer.current
    triggerLoad.mockImplementationOnce(async () => loaderState.complete())
    observer.intersect()
    await tick()
    expect(observer.disconnect).toHaveBeenCalledOnce()
    expect(observe).toHaveBeenCalledTimes(4)
    expect(document.body.textContent).toContain("No more data")
  }
)

it("ignores an intersection queued before a controller error", async () => {
  const { loaderState, triggerLoad } = renderLoader()
  loaderState.error()
  Observer.current.intersect()
  await tick()

  expect(triggerLoad).not.toHaveBeenCalled()
  expect(loaderState.status).toBe("ERROR")
})

it("ignores an intersection queued for a previous controller", async () => {
  const { props, triggerLoad } = renderLoader()
  props.loaderState = new LoaderState()

  Observer.current.intersect()
  await tick()

  expect(triggerLoad).not.toHaveBeenCalled()
})

it("cancels a response already queued when the controller resets", async () => {
  const { loaderState, triggerLoad } = renderLoader()
  const page = Promise.withResolvers<void>()
  const commitPage = vi.fn()
  triggerLoad.mockImplementationOnce((state, signal) =>
    page.promise.then(() => {
      if (signal.aborted) return
      commitPage()
      state.complete()
    })
  )
  Observer.current.intersect()
  await tick()
  page.resolve()
  loaderState.reset()
  expect(triggerLoad.mock.calls[0][1].aborted).toBe(true)
  await tick()

  expect(commitPage).not.toHaveBeenCalled()
  expect(loaderState.status).toBe("READY")
})

it("offers a manual retry on rejection and stops observing on completion until reset", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {})
  const { triggerLoad, loaderState } = renderLoader()
  triggerLoad.mockRejectedValueOnce(new Error("offline"))
  Observer.current.intersect()
  await tick()
  const button = document.querySelector("button")!
  expect(button.textContent).toContain("Retry")
  button.click()
  await tick()
  expect(triggerLoad).toHaveBeenCalledTimes(2)
  const observer = Observer.current
  loaderState.complete()
  flushSync()
  expect(document.body.textContent).toContain("No more data")
  expect(observer.disconnect).toHaveBeenCalledOnce()
  loaderState.reset()
  flushSync()
  expect(Observer.current).not.toBe(observer)
  triggerLoad.mockImplementationOnce(async () => loaderState.complete())
  Observer.current.intersect()
  await tick()
  expect(document.body.textContent).toContain("No results")
})

it("resets on a changed key without disturbing initial or unchanged data", async () => {
  const loaderState = new LoaderState()
  loaderState.loaded()
  loaderState.complete()
  const { props, triggerLoad } = renderLoader({ loaderState, resetKey: "first" })
  triggerLoad.mockImplementation(async () => loaderState.complete())

  expect(document.body.textContent).toContain("No more data")
  props.resetKey = "first"
  flushSync()
  expect(loaderState.resetVersion).toBe(0)
  props.resetKey = "second"
  flushSync()
  expect(loaderState.resetVersion).toBe(1)
  expect(loaderState.isFirstLoad).toBe(true)
  Observer.current.intersect()
  await tick()
  expect(document.body.textContent).toContain("No results")
})

it("loads one page per manual click without an observer or a cooldown", async () => {
  vi.stubGlobal("IntersectionObserver", undefined)
  const { triggerLoad, loaderState } = renderLoader({ manual: true, loopMaxCalls: 1 })
  expect(triggerLoad).not.toHaveBeenCalled()
  const button = document.querySelector("button")!
  expect(button.textContent).toContain("Load more")
  button.click()
  button.click()
  flushSync()
  expect(document.body.textContent).toContain("Loading")
  await tick()
  expect(triggerLoad).toHaveBeenCalledOnce()
  triggerLoad.mockImplementationOnce(async () => loaderState.error())
  document.querySelector("button")!.click()
  await tick()
  expect(document.body.textContent).toContain("Retry")
  triggerLoad.mockImplementationOnce(async () => loaderState.complete())
  document.querySelector("button")!.click()
  await tick()
  expect(document.body.textContent).toContain("No more data")
  expect(document.querySelector("button")).toBeNull()
  loaderState.reset()
  flushSync()
  expect(document.body.textContent).toContain("Load more")
})

it("provides a guarded callback and disabled state to a custom manual control", async () => {
  let load!: () => Promise<void>
  const { triggerLoad } = renderLoader({
    manual: true,
    disabled: true,
    loadButton: createRawSnippet<[() => Promise<void>, boolean]>((getLoad, getDisabled) => {
      load = getLoad()
      return { render: () => `<span>${getDisabled() ? "Paused" : "Next"}</span>` }
    })
  })
  expect(document.body.textContent).toContain("Paused")
  await load()
  expect(triggerLoad).not.toHaveBeenCalled()
})

it("pauses observation and retries without canceling the pending load", async () => {
  const request = Promise.withResolvers<void>()
  const { props, triggerLoad } = renderLoader({ disabled: false })
  triggerLoad.mockReturnValue(request.promise)

  const observer = Observer.current
  props.disabled = true
  flushSync()
  expect(observer.disconnect).toHaveBeenCalledOnce()
  observer.intersect()
  expect(triggerLoad).not.toHaveBeenCalled()
  props.disabled = false
  flushSync()
  expect(Observer.current).not.toBe(observer)
  Observer.current.intersect()
  props.disabled = true
  flushSync()
  const [state, signal] = triggerLoad.mock.calls[0]
  expect(signal.aborted).toBe(false)
  state.error()
  request.resolve()
  await tick()
  const retry = document.querySelector("button")!
  expect(retry.disabled).toBe(true)
  retry.click()
  expect(triggerLoad).toHaveBeenCalledOnce()
  props.disabled = false
  flushSync()
  retry.click()
  await tick()
  expect(triggerLoad).toHaveBeenCalledTimes(2)
})

it("keeps a top retry pending when reset and retry happen in the same event", async () => {
  const root = document.createElement("div")
  const height = vi.spyOn(root, "scrollHeight", "get").mockReturnValue(800)
  let retry!: () => Promise<void>
  const { destroy, loaderState, triggerLoad } = renderLoader({
    direction: "top",
    intersectionOptions: { root },
    error: createRawSnippet<[() => Promise<void>]>((getRetry) => {
      retry = getRetry()
      return { render: () => "<span>Retry</span>" }
    })
  })
  loaderState.error()
  flushSync()
  const request = Promise.withResolvers<void>()
  triggerLoad.mockImplementationOnce(() => {
    loaderState.loaded()
    return request.promise
  })
  loaderState.reset()
  const loading = retry()
  flushSync()
  root.scrollTop = 90
  root.dispatchEvent(new Event("scroll"))
  Observer.current.intersect()
  height.mockReturnValue(1000)
  request.resolve()
  await loading
  await destroy()
  expect(triggerLoad).toHaveBeenCalledOnce()
  expect(root.scrollTop).toBe(290)
})

it("cancels the previous request on key or controller changes without showing an error", async () => {
  const { props, loaderState: state, triggerLoad } = renderLoader({ resetKey: "first" })
  triggerLoad.mockImplementation(
    (_state, signal) =>
      new Promise<void>((_, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason))
      })
  )

  Observer.current.intersect()
  props.resetKey = "second"
  await tick()
  expect(triggerLoad.mock.calls[0][1].aborted).toBe(true)
  Observer.current.intersect()
  expect(triggerLoad.mock.calls[1][1].aborted).toBe(false)
  props.loaderState = new LoaderState()
  await tick()
  expect(triggerLoad.mock.calls[1][1].aborted).toBe(true)
  expect(state.status).toBe("READY")
  expect(document.querySelector('[role="alert"]')).toBeNull()
})

it("rechecks a ready target and clears load history and cooldown on reset", async () => {
  vi.useFakeTimers()
  const { loaderState } = renderLoader({ loopMaxCalls: 2 })
  Observer.current.intersect()
  await tick()
  const ready = Observer.current
  loaderState.reset()
  flushSync()
  expect(Observer.current).not.toBe(ready)
  Observer.current.intersect()
  await tick()
  expect(document.body.textContent).not.toContain("Potential loop")
  const observer = Observer.current
  observer.intersect()
  await tick()
  expect(document.body.textContent).toContain("Potential loop")
  loaderState.reset()
  flushSync()
  expect(document.body.textContent).not.toContain("Potential loop")
  expect(Observer.current).not.toBe(observer)
  expect(vi.getTimerCount()).toBe(0)
})

it.each(["resolve", "reject"] as const)(
  "ignores an old request that settles after reset (%s)",
  async (settle) => {
    const { loaderState, triggerLoad } = renderLoader()
    const old = Promise.withResolvers<void>()
    const current = Promise.withResolvers<void>()
    triggerLoad.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise)
    Observer.current.intersect()
    flushSync()
    loaderState.reset()
    flushSync()
    Observer.current.intersect()
    expect(triggerLoad).toHaveBeenCalledTimes(2)
    expect(triggerLoad.mock.calls[0][1].aborted).toBe(true)
    expect(triggerLoad.mock.calls[1][1].aborted).toBe(false)
    old[settle]()
    await tick()
    expect(loaderState.status).toBe("LOADING")
    expect(loaderState.isFirstLoad).toBe(true)
    current.resolve()
    await tick()
    expect(loaderState.status).toBe("READY")
    expect(loaderState.isFirstLoad).toBe(false)
  }
)

it("counts successful loads in a rolling window and resumes after cooldown", async () => {
  vi.useFakeTimers()
  renderLoader({
    loopMaxCalls: 3,
    loopDetectionTimeout: 100,
    loopTimeout: 500
  })
  for (const delay of [0, 60, 60]) {
    vi.advanceTimersByTime(delay)
    Observer.current.intersect()
    await tick()
  }
  expect(document.body.textContent).not.toContain("Potential loop")
  const observer = Observer.current
  observer.intersect()
  await tick()
  expect(document.body.textContent).toContain("Potential loop")
  vi.advanceTimersByTime(500)
  flushSync()
  expect(Observer.current).not.toBe(observer)
  expect(document.body.textContent).not.toContain("Potential loop")
})

it("clears automatic cooldown when entering manual mode and keeps retries available", async () => {
  vi.useFakeTimers()
  const { props, triggerLoad } = renderLoader({ manual: false, loopMaxCalls: 1 })

  Observer.current.intersect()
  await tick()
  expect(document.body.textContent).toContain("Potential loop")
  props.manual = true
  flushSync()
  expect(vi.getTimerCount()).toBe(0)
  triggerLoad.mockImplementationOnce(async (state) => state.error())
  document.querySelector("button")!.click()
  await tick()
  props.manual = false
  flushSync()
  expect(document.body.textContent).toContain("Retry")
  document.querySelector("button")!.click()
  await tick()
  expect(triggerLoad).toHaveBeenCalledTimes(3)
})

it("does not count a manual request that finishes in automatic mode", async () => {
  const page = Promise.withResolvers<void>()
  const { props, triggerLoad } = renderLoader({ manual: true, loopMaxCalls: 1 })
  triggerLoad.mockReturnValue(page.promise)

  document.querySelector("button")!.click()
  props.manual = false
  flushSync()
  page.resolve()
  await vi.waitFor(() => expect(document.querySelector('[aria-busy="false"]')).toBeTruthy())
  expect(document.body.textContent).not.toContain("Potential loop")
})

it("lets callbacks guard late error writes while keeping the same controller", async () => {
  const { loaderState, triggerLoad } = renderLoader()
  const old = Promise.withResolvers<void>()
  const fresh = Promise.withResolvers<void>()
  triggerLoad
    .mockImplementationOnce(async (state, signal) => {
      try {
        await old.promise
      } catch {
        if (!signal.aborted) state.error()
      }
    })
    .mockReturnValueOnce(fresh.promise)
  Observer.current.intersect()
  loaderState.reset()
  flushSync()
  Observer.current.intersect()
  expect(triggerLoad.mock.calls[0][0]).toBe(loaderState)
  expect(triggerLoad.mock.calls[1][0]).toBe(loaderState)
  old.reject(new DOMException("Aborted", "AbortError"))
  await tick()
  expect(loaderState.status).toBe("LOADING")
  fresh.resolve()
  await tick()
  expect(loaderState.status).toBe("READY")
  expect(loaderState.isFirstLoad).toBe(false)
})

it("keeps a replacement controller's server data when its key changes too", async () => {
  const { props, triggerLoad } = renderLoader({ resetKey: 1 })
  triggerLoad.mockReturnValue(new Promise<void>(() => {}))

  Observer.current.intersect()
  const next = new LoaderState({ initiallyLoaded: true })
  next.complete()
  props.loaderState = next
  props.resetKey = 2
  await tick()
  expect(triggerLoad.mock.calls[0][1].aborted).toBe(true)
  expect(next.resetVersion).toBe(0)
  expect(document.body.textContent).toContain("No more data")
  props.resetKey = 3
  await tick()
  expect(next.resetVersion).toBe(1)
  expect(next.status).toBe("READY")
})

it("reports pending and disabled retries to custom error controls", async () => {
  const page = Promise.withResolvers<void>()

  let retry!: () => Promise<void>
  let unavailable!: () => boolean
  const { props, triggerLoad } = renderLoader({
    disabled: false,

    error: createRawSnippet<[() => Promise<void>, boolean]>((getRetry, getDisabled) => {
      retry = getRetry()
      unavailable = getDisabled
      return { render: () => "<span>Try again</span>" }
    })
  })
  triggerLoad.mockImplementation(async (state) => {
    state.error()
    await page.promise
  })

  Observer.current.intersect()
  flushSync()
  expect(unavailable()).toBe(true)
  await retry()
  page.resolve()
  await vi.waitFor(() => expect(unavailable()).toBe(false))
  props.disabled = true
  flushSync()
  expect(unavailable()).toBe(true)
  await retry()
  expect(triggerLoad).toHaveBeenCalledOnce()
  props.disabled = false
  flushSync()
  expect(unavailable()).toBe(false)
  await retry()
  expect(triggerLoad).toHaveBeenCalledTimes(2)
})

it("keeps keyboard focus through manual loads, retries and completion", async () => {
  const { triggerLoad } = renderLoader({ manual: true })
  const target = document.querySelector(".infinite-intersection-target")!
  const button = () => document.querySelector("button")!
  button().focus()
  for (const action of ["loaded", "error", "loaded", "complete"] as const) {
    const page = Promise.withResolvers<void>()
    triggerLoad.mockImplementationOnce(async (state) => {
      await page.promise
      state[action]()
    })
    button().click()
    flushSync()
    expect(document.activeElement).toBe(target)
    page.resolve()
    await vi.waitFor(() => {
      expect(target.getAttribute("aria-busy")).toBe("false")
      expect(document.activeElement).toBe(action === "complete" ? target : button())
    })
  }
})

it("does not steal focus when the reader moves on during a manual load", async () => {
  const { triggerLoad } = renderLoader({ manual: true })
  const page = Promise.withResolvers<void>()
  triggerLoad.mockReturnValueOnce(page.promise)
  const button = document.querySelector("button")!
  const other = document.createElement("input")
  document.body.append(other)
  button.focus()
  button.click()
  flushSync()
  other.focus()
  page.resolve()
  await vi.waitFor(() => expect(document.querySelector("button")).toBeTruthy())
  expect(document.activeElement).toBe(other)
  other.remove()
})

it("releases a settled request before later reset and unmount", async () => {
  const { destroy, loaderState, triggerLoad } = renderLoader()
  Observer.current.intersect()
  await tick()
  const signal = triggerLoad.mock.calls[0][1]
  loaderState.reset()
  await destroy()
  expect(signal.aborted).toBe(false)
})

it("ignores retained manual controls after unmount", async () => {
  let load!: () => Promise<void>
  const { destroy, triggerLoad } = renderLoader({
    manual: true,
    loadButton: createRawSnippet<[() => Promise<void>, boolean]>((getLoad) => {
      load = getLoad()
      return { render: () => "<span>More</span>" }
    })
  })
  await destroy()
  await load()
  expect(triggerLoad).not.toHaveBeenCalled()
})

it("disposes the cooldown timer on unmount", async () => {
  vi.useFakeTimers()
  const { destroy } = renderLoader({ loopMaxCalls: 1 })
  Observer.current.intersect()
  await tick()
  expect(vi.getTimerCount()).toBe(1)
  await destroy()
  expect(vi.getTimerCount()).toBe(0)
})
