import { expect, it, vi } from "vitest"
import { createRawSnippet, flushSync, tick } from "svelte"
import { LoaderState, LoadResult } from "./index.js"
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

it.each([false, true])(
  "keeps the private controller's final page when rows appear (after reset %s)",
  async (reset) => {
    const { props, triggerLoad } = renderLoader({
      loaderState: undefined,
      initiallyLoaded: reset,
      resetKey: "first"
    })
    if (reset) {
      props.resetKey = "second"
      props.initiallyLoaded = false
      flushSync()
    }
    triggerLoad.mockImplementationOnce(() => {
      props.initiallyLoaded = true
      return LoadResult.lastPage
    })
    Observer.current.intersect()
    expect(triggerLoad.mock.calls[0][0].hasResults).toBe(false)
    await tick()
    Observer.current.intersect()
    expect(triggerLoad).toHaveBeenCalledOnce()
    expect(document.body.textContent).toContain("No more data")
  }
)

it("keeps an in-flight private request when initiallyLoaded changes", async () => {
  const { props, triggerLoad } = renderLoader({ loaderState: undefined, initiallyLoaded: false })
  const page = Promise.withResolvers<void>()
  triggerLoad.mockReturnValueOnce(page.promise)
  Observer.current.intersect()
  const [state, signal] = triggerLoad.mock.calls[0]
  props.initiallyLoaded = true
  flushSync()
  expect(signal.aborted).toBe(false)
  expect(state.isPending).toBe(true)
  page.resolve()
  await tick()
  expect(state.canLoad).toBe(true)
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

it("keeps the built-in styles enabled by default with a custom wrapper class", async () => {
  renderLoader({ class: "feed" })
  const wrapper = document.querySelector(".infinite-loader-wrapper.feed")!
  expect(wrapper.classList.contains("infinite-loader--unstyled")).toBe(false)
  expect(wrapper.lastElementChild).toBe(Observer.current.observe.mock.calls[0][0])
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

it("offers a manual retry on rejection and stops observing on completion until reset", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {})
  const { triggerLoad, loaderState } = renderLoader()
  const failure = new Error("offline")
  triggerLoad.mockRejectedValueOnce(failure)
  Observer.current.intersect()
  await tick()
  expect(loaderState.cause).toBe(failure)
  expect(log).not.toHaveBeenCalled()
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

it("accepts a synchronous callback without starting overlapping loads", async () => {
  const { triggerLoad, loaderState } = renderLoader({ loopProtection: { maxCalls: 1 } })
  triggerLoad.mockImplementation(() => {})
  const observer = Observer.current
  observer.intersect()
  observer.intersect()
  await tick()
  expect(triggerLoad).toHaveBeenCalledOnce()
  expect(loaderState.hasResults).toBe(true)
  expect(document.body.textContent).toContain("Potential loop")
})

it("retries a synchronous exception and honors explicit completion", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {})
  const { triggerLoad, loaderState } = renderLoader({ manual: true })
  const cause = new Error("Cache unavailable")
  triggerLoad
    .mockImplementationOnce(() => {
      throw cause
    })
    .mockImplementationOnce((state) => state.complete())
  document.querySelector("button")!.click()
  await tick()
  expect(loaderState.cause).toBe(cause)
  expect(log).not.toHaveBeenCalled()
  expect(document.body.textContent).toContain("Retry")
  document.querySelector("button")!.click()
  await tick()
  expect(loaderState.cause).toBeUndefined()
  expect(document.body.textContent).toContain("No results")
})
