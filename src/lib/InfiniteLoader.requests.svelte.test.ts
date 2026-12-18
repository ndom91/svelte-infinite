import { expect, it, vi } from "vitest"
import { createRawSnippet, flushSync, mount, tick, unmount } from "svelte"
import { LoaderState, LoadResult, type LoadHandler } from "./index.js"
import ConditionalLoader from "../test/ConditionalLoader.svelte"
import { Observer } from "../test/observer"
import { renderLoader } from "../test/loader.svelte.js"

it("aborts pending work on unmount without marking the page loaded", async () => {
  const root = document.createElement("div")
  const remove = vi.spyOn(root, "removeEventListener")
  const { destroy, triggerLoad, loaderState } = renderLoader({
    direction: "top",
    intersectionOptions: { root }
  })
  const request = Promise.withResolvers<LoadResult>()
  triggerLoad.mockReturnValueOnce(request.promise)
  Observer.current.intersect()
  await destroy()
  expect(triggerLoad.mock.calls[0][1].aborted).toBe(true)
  expect(loaderState.isFirstLoad).toBe(true)
  expect(remove).toHaveBeenCalledWith("scroll", expect.any(Function))
  vi.spyOn(root, "scrollHeight", "get").mockReturnValue(200)
  request.resolve(LoadResult.lastPage)
  await tick()
  expect(root.scrollTop).toBe(0)
  expect(loaderState.status).toBe("READY")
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

it.each(["resolve", "reject"] as const)(
  "ignores an old request that settles after reset (%s)",
  async (settle) => {
    const { loaderState, triggerLoad } = renderLoader()
    const old = Promise.withResolvers<LoadResult>()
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
    old[settle](LoadResult.lastPage)
    await tick()
    expect(loaderState.status).toBe("LOADING")
    expect(loaderState.cause).toBeUndefined()
    expect(loaderState.isFirstLoad).toBe(true)
    current.resolve()
    await tick()
    expect(loaderState.status).toBe("READY")
    expect(loaderState.isFirstLoad).toBe(false)
  }
)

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
  const request = Promise.withResolvers<LoadResult>()
  triggerLoad.mockReturnValue(request.promise)

  Observer.current.intersect()
  const next = new LoaderState({ initiallyLoaded: true })
  next.complete()
  props.loaderState = next
  props.resetKey = 2
  await tick()
  expect(triggerLoad.mock.calls[0][1].aborted).toBe(true)
  request.resolve(LoadResult.loaded)
  await tick()
  expect(triggerLoad.mock.calls[0][0].hasResults).toBe(false)
  expect(next.resetVersion).toBe(0)
  expect(document.body.textContent).toContain("No more data")
  props.resetKey = 3
  await tick()
  expect(next.resetVersion).toBe(1)
  expect(next.status).toBe("READY")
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

it.each([true, false])(
  "aborts a same-event unmount and preserves explicit errors (error %s)",
  async (fail) => {
    const loaderState = new LoaderState()
    const pending = Promise.withResolvers<LoadResult>()
    const triggerLoad = vi.fn<LoadHandler>(() => pending.promise)
    const component = mount(ConditionalLoader, {
      target: document.body,
      props: { loaderState, triggerLoad, manual: true }
    })
    try {
      flushSync()
      const loading = loaderState.load()
      if (fail) loaderState.error("offline")
      component.hide()
      flushSync()
      expect(triggerLoad.mock.calls[0][1].aborted).toBe(true)
      expect(loaderState.status).toBe(fail ? "ERROR" : "READY")
      expect(loaderState.canLoad).toBe(false)
      expect(loaderState.isPending).toBe(false)
      pending.resolve(LoadResult.lastPage)
      await loading
      expect(loaderState.hasResults).toBe(false)
    } finally {
      await unmount(component)
    }
  }
)

it("isolates pending requests across controllers with the same reset version", async () => {
  const { loaderState: old, props, triggerLoad } = renderLoader({ manual: true })
  const next = new LoaderState()
  const stale = Promise.withResolvers<void>()
  const fresh = Promise.withResolvers<void>()
  triggerLoad.mockReturnValueOnce(stale.promise).mockReturnValueOnce(fresh.promise)
  const first = old.load()
  props.loaderState = next
  expect(old.isPending).toBe(false)
  flushSync()
  expect(triggerLoad.mock.calls[0][1].aborted).toBe(true)
  expect(next.canLoad).toBe(true)
  const second = next.load()
  stale.reject(new Error("stale"))
  await first
  expect(next.isPending).toBe(true)
  expect(next.isLoading).toBe(true)
  fresh.resolve()
  await second
  expect(next.canLoad).toBe(true)
  expect(old.canLoad).toBe(false)
})
