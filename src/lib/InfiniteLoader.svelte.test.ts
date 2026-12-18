import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { createRawSnippet, flushSync, mount, tick, unmount, type ComponentProps } from "svelte"
import { InfiniteLoader, LoaderState } from "./index.js"
import { Observer } from "../test/observer"

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", Observer)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function renderLoader(props: Partial<ComponentProps<typeof InfiniteLoader>> = {}) {
  const loaderState = new LoaderState()
  const triggerLoad = vi.fn(async () => {})
  const component = mount(InfiniteLoader, {
    target: document.body,
    props: {
      loaderState,
      triggerLoad,
      children: createRawSnippet(() => ({ render: () => "<span>List</span>" })),
      ...props
    }
  })
  flushSync()
  return { loaderState, triggerLoad, component }
}

it("keeps the built-in styles enabled by default with a custom wrapper class", async () => {
  const { component } = renderLoader({ class: "feed" })
  const wrapper = document.querySelector(".infinite-loader-wrapper.feed")!
  expect(wrapper.classList.contains("infinite-loader--unstyled")).toBe(false)
  await unmount(component)
})

it("keeps the target and loading behavior in unstyled mode", async () => {
  const { component, triggerLoad } = renderLoader({ unstyled: true, class: "feed compact" })
  const wrapper = document.querySelector(
    ".infinite-loader-wrapper.infinite-loader--unstyled.feed.compact"
  )!
  const target = wrapper.querySelector(".infinite-intersection-target")!
  expect(Observer.current.observe).toHaveBeenCalledWith(target)
  Observer.current.intersect()
  flushSync()
  expect(triggerLoad).toHaveBeenCalledOnce()
  expect(target.getAttribute("aria-busy")).toBe("true")
  await tick()
  expect(target.getAttribute("aria-busy")).toBe("false")
  await unmount(component)
})

it("waits for the pending load and rechecks the target even when it stayed visible", async () => {
  const { triggerLoad, component } = renderLoader()
  const observer = Observer.current
  expect(observer.options.rootMargin).toBe("0px 0px 200px 0px")
  observer.intersect(false)
  expect(triggerLoad).not.toHaveBeenCalled()

  observer.intersect()
  observer.intersect()
  flushSync()
  expect(triggerLoad).toHaveBeenCalledTimes(1)
  expect(document.querySelector('[aria-busy="true"]')?.textContent).toContain("Loading")
  expect(observer.disconnect).toHaveBeenCalledOnce()
  await tick()
  expect(Observer.current).not.toBe(observer)
  observer.intersect()
  expect(triggerLoad).toHaveBeenCalledTimes(1)
  Observer.current.intersect()
  await tick()
  expect(triggerLoad).toHaveBeenCalledTimes(2)
  await unmount(component)
  expect(Observer.current.disconnect).toHaveBeenCalledOnce()
})

it("offers a manual retry on rejection and stops observing on completion until reset", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {})
  const { triggerLoad, loaderState, component } = renderLoader()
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
  await unmount(component)
})

it("counts successful loads in a rolling window and resumes after cooldown", async () => {
  vi.useFakeTimers()
  const { component } = renderLoader({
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
  await unmount(component)
})
