import { expect, it, vi } from "vitest"
import { flushSync, tick } from "svelte"
import { Observer } from "../test/observer"
import { renderLoader } from "../test/loader.svelte.js"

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

it("disposes the cooldown timer on unmount", async () => {
  vi.useFakeTimers()
  const { destroy } = renderLoader({ loopMaxCalls: 1 })
  Observer.current.intersect()
  await tick()
  expect(vi.getTimerCount()).toBe(1)
  await destroy()
  expect(vi.getTimerCount()).toBe(0)
})

it("applies grouped loop limits before individual props", async () => {
  vi.useFakeTimers()
  const { loaderState } = renderLoader({
    loopProtection: { maxCalls: 2, windowMs: 100, cooldownMs: 400 },
    loopMaxCalls: 1,
    loopDetectionTimeout: 500,
    loopTimeout: 1000
  })
  await loaderState.load()
  expect(loaderState.isCoolingOff).toBe(false)
  vi.advanceTimersByTime(100)
  await loaderState.load()
  expect(loaderState.isCoolingOff).toBe(false)
  await loaderState.load()
  expect(loaderState.isCoolingOff).toBe(true)
  vi.advanceTimersByTime(399)
  expect(loaderState.isCoolingOff).toBe(true)
  vi.advanceTimersByTime(1)
  expect(loaderState.isCoolingOff).toBe(false)
})

it("keeps history on option updates and falls back to individual props per field", async () => {
  vi.useFakeTimers()
  const { loaderState, props } = renderLoader({
    loopProtection: { maxCalls: 3 },
    loopTimeout: 50
  })
  await loaderState.load()
  props.loopProtection = { maxCalls: 2 }
  flushSync()
  await loaderState.load()
  expect(loaderState.isCoolingOff).toBe(true)
  props.loopProtection = { cooldownMs: 250 }
  flushSync()
  expect(loaderState.isCoolingOff).toBe(true)
  vi.advanceTimersByTime(50)
  expect(loaderState.isCoolingOff).toBe(false)
})

it("disables loop protection without disabling automatic loads and starts fresh on re-enable", async () => {
  vi.useFakeTimers()
  const { props, loaderState, triggerLoad } = renderLoader({ loopProtection: { maxCalls: 1 } })
  await loaderState.load()
  expect(loaderState.isCoolingOff).toBe(true)
  props.loopProtection = false
  flushSync()
  expect(vi.getTimerCount()).toBe(0)
  for (let i = 0; i < 6; i++) {
    Observer.current.intersect()
    await tick()
  }
  expect(triggerLoad).toHaveBeenCalledTimes(7)
  props.loopProtection = { maxCalls: 2 }
  flushSync()
  await loaderState.load()
  expect(loaderState.canLoad).toBe(true)
  await loaderState.load()
  expect(loaderState.isCoolingOff).toBe(true)
})
