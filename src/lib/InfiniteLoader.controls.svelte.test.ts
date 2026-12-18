import { expect, it, vi } from "vitest"
import { createRawSnippet, flushSync, tick } from "svelte"
import { LoaderState, LoadResult } from "./index.js"
import { Observer } from "../test/observer"
import { renderLoader } from "../test/loader.svelte.js"

it("loads one page per manual click without an observer or a cooldown", async () => {
  vi.stubGlobal("IntersectionObserver", undefined)
  const { triggerLoad, loaderState } = renderLoader({
    manual: true,
    loopProtection: { maxCalls: 1 }
  })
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

it("reports pending and disabled retries to custom error controls", async () => {
  const page = Promise.withResolvers<void>()

  let retry!: () => Promise<void>
  let unavailable!: () => boolean
  const { props, triggerLoad, loaderState } = renderLoader({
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

  const pending = loaderState.load()
  flushSync()
  expect(unavailable()).toBe(true)
  await retry()
  page.resolve()
  await pending
  expect(unavailable()).toBe(false)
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

it.each(["loadButton", "error"] as const)(
  "keeps a retained %s action scoped to its original controller",
  async (snippet) => {
    let getAction!: () => () => Promise<void>
    const original = new LoaderState()
    const replacement = new LoaderState()
    if (snippet === "error") {
      original.error()
      replacement.error()
    }
    const { props, triggerLoad } = renderLoader({
      manual: true,
      loaderState: original,
      [snippet]: createRawSnippet<[() => Promise<void>]>((action) => {
        getAction = action
        return { render: () => "<span>Control</span>" }
      })
    })
    const saved = getAction()
    props.loaderState = replacement
    flushSync()
    await saved()
    expect(triggerLoad).not.toHaveBeenCalled()
    await getAction()()
    expect(triggerLoad).toHaveBeenCalledOnce()
    expect(triggerLoad.mock.calls[0][0]).toBe(replacement)
  }
)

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

it.each(["throw", "report"] as const)(
  "passes the original cause to custom errors and clears it on retry (%s)",
  async (mode) => {
    const cause = mode === "throw" ? new Error("offline") : { code: 429 }
    let retry!: () => Promise<void>
    let received: unknown
    const { triggerLoad, loaderState } = renderLoader({
      error: createRawSnippet<[() => Promise<void>, boolean, unknown]>(
        (getRetry, _disabled, getCause) => {
          retry = getRetry()
          received = getCause()
          return { render: () => "<span>Failed</span>" }
        }
      )
    })
    triggerLoad.mockImplementationOnce(async (state) => {
      if (mode === "throw") throw cause
      state.error(cause)
    })
    Observer.current.intersect()
    await tick()
    expect(received).toBe(cause)
    expect(loaderState.cause).toBe(cause)
    const pending = retry()
    expect(loaderState.cause).toBeUndefined()
    await pending
  }
)

it("keeps failure details out of the default error message", async () => {
  const { triggerLoad } = renderLoader()
  triggerLoad.mockImplementationOnce(async (state) => state.error("private details"))
  Observer.current.intersect()
  await tick()
  expect(document.body.textContent).toContain("Retry")
  expect(document.body.textContent).not.toContain("private details")
})

it("keeps the manual button disabled when loaded() precedes settlement", async () => {
  const page = Promise.withResolvers<void>()
  const { triggerLoad, loaderState } = renderLoader({ manual: true })
  triggerLoad.mockImplementationOnce((state) => {
    state.loaded()
    return page.promise
  })
  const button = document.querySelector("button")!
  button.click()
  flushSync()
  expect(loaderState.isReady).toBe(true)
  expect(loaderState.hasResults).toBe(true)
  expect(button.disabled).toBe(true)
  button.click()
  expect(triggerLoad).toHaveBeenCalledOnce()
  page.resolve()
  await tick()
  expect(button.disabled).toBe(false)
})

it.each([true, false])(
  "shares request guards with external controls (manual %s)",
  async (manual) => {
    const { loaderState: state, triggerLoad, props } = renderLoader({ manual, disabled: true })
    const { load, retry } = state
    expect(state.canLoad).toBe(false)
    await load()
    props.disabled = false
    flushSync()
    expect(state.canLoad).toBe(true)
    expect(state.canRetry).toBe(false)
    await retry()
    expect(triggerLoad).not.toHaveBeenCalled()

    const request = Promise.withResolvers<void>()
    triggerLoad.mockImplementationOnce((current) => {
      current.loaded()
      return request.promise
    })
    const pending = load()
    expect(state.isLoading).toBe(false)
    expect(state.isPending).toBe(true)
    expect(state.canLoad).toBe(false)
    if (!manual) Observer.current.intersect()
    await load()
    expect(triggerLoad).toHaveBeenCalledOnce()
    request.resolve()
    await pending
    expect(state.isPending).toBe(false)
    expect(state.canLoad).toBe(true)

    triggerLoad.mockImplementationOnce((current) => current.error("offline"))
    await load()
    expect(state.canLoad).toBe(false)
    expect(state.canRetry).toBe(true)
    await load()
    props.disabled = true
    flushSync()
    await retry()
    expect(state.canRetry).toBe(false)
    expect(triggerLoad).toHaveBeenCalledTimes(2)
    props.disabled = false
    flushSync()
    triggerLoad.mockReturnValueOnce(LoadResult.lastPage)
    await retry()
    expect(state.isComplete).toBe(true)
    expect(state.canLoad).toBe(false)
    expect(state.canRetry).toBe(false)
    await load()
    await retry()
    expect(triggerLoad).toHaveBeenCalledTimes(3)
  }
)

it("disconnects external controls on replacement and unmount", async () => {
  const { loaderState: old, triggerLoad, props, destroy } = renderLoader({ manual: true })
  const next = new LoaderState()
  expect(next.canLoad).toBe(false)
  await next.load()
  props.loaderState = next
  const stale = old.load()
  flushSync()
  await stale
  expect(old.canLoad).toBe(false)
  await old.load()
  expect(triggerLoad).not.toHaveBeenCalled()
  await next.load()
  expect(triggerLoad.mock.calls[0][0]).toBe(next)
  await destroy()
  expect(next.canLoad).toBe(false)
  next.error()
  expect(next.canRetry).toBe(false)
  await next.retry()
  expect(triggerLoad).toHaveBeenCalledOnce()
})

it("keeps a new programmatic load pending when the old request settles after reset", async () => {
  const { loaderState: state, triggerLoad } = renderLoader({ manual: true })
  const stale = Promise.withResolvers<LoadResult>()
  const fresh = Promise.withResolvers<void>()
  triggerLoad.mockReturnValueOnce(stale.promise).mockReturnValueOnce(fresh.promise)
  const first = state.load()
  expect(state.isLoading).toBe(true)
  expect(state.isReady).toBe(false)
  expect(state.isComplete).toBe(false)
  expect(state.isError).toBe(false)
  state.reset()
  expect(state.isPending).toBe(false)
  const second = state.load()
  stale.resolve(LoadResult.lastPage)
  await first
  expect(state.isPending).toBe(true)
  expect(state.isLoading).toBe(true)
  fresh.resolve()
  await second
  expect(state.canLoad).toBe(true)
})

it("updates external controls as a cooldown starts, expires or resets", async () => {
  vi.useFakeTimers()
  const {
    loaderState: state,
    triggerLoad,
    destroy
  } = renderLoader({ loopProtection: { maxCalls: 1 } })
  await state.load()
  expect(state.isCoolingOff).toBe(true)
  expect(state.canLoad).toBe(false)
  await state.load()
  expect(triggerLoad).toHaveBeenCalledOnce()
  vi.advanceTimersByTime(3000)
  expect(state.isCoolingOff).toBe(false)
  expect(state.canLoad).toBe(true)
  await state.load()
  state.reset()
  expect(state.isCoolingOff).toBe(false)
  await state.load()
  expect(state.isCoolingOff).toBe(true)
  await destroy()
  expect(state.isCoolingOff).toBe(false)
})

it("does not invalidate disconnected controls when another list mounts or unmounts", async () => {
  const unrelated = new LoaderState()
  const check = vi.fn(() => unrelated.canLoad)
  const dispose = $effect.root(() => {
    $effect(() => {
      check()
    })
  })
  try {
    flushSync()
    expect(check).toHaveReturnedWith(false)
    const { destroy } = renderLoader({ manual: true })
    await destroy()
    flushSync()
    expect(check).toHaveBeenCalledOnce()
  } finally {
    dispose()
  }
})
