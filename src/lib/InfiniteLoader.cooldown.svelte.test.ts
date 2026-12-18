import { LoaderState } from "./index.js"
import { expect, it, vi } from "vitest"
import { flushSync, tick } from "svelte"
import { Observer } from "../test/observer"
import { renderLoader } from "../test/loader.svelte.js"

it("rechecks a ready target and clears load history and cooldown on reset", async () => {
  vi.useFakeTimers()
  const { loaderState } = renderLoader({ loopProtection: { maxCalls: 2 } })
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
    loopProtection: { maxCalls: 3, windowMs: 100, cooldownMs: 500 }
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
  const { props, triggerLoad } = renderLoader({ manual: false, loopProtection: { maxCalls: 1 } })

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
  const { props, triggerLoad } = renderLoader({ manual: true, loopProtection: { maxCalls: 1 } })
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
  const { destroy } = renderLoader({ loopProtection: { maxCalls: 1 } })
  Observer.current.intersect()
  await tick()
  expect(vi.getTimerCount()).toBe(1)
  await destroy()
  expect(vi.getTimerCount()).toBe(0)
})

it("excludes loads at the window boundary and resumes exactly at cooldown expiry", async () => {
  vi.useFakeTimers()
  const { loaderState } = renderLoader({
    loopProtection: { maxCalls: 2, windowMs: 100, cooldownMs: 400 }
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

it("keeps history and active cooldowns on option updates", async () => {
  vi.useFakeTimers()
  const { loaderState, props } = renderLoader({
    loopProtection: { maxCalls: 3 }
  })
  await loaderState.load()
  props.loopProtection = { maxCalls: 2, cooldownMs: 50 }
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

it.each([0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
  "uses five calls for invalid maxCalls %s and keeps the configured cooldown",
  async (maxCalls) => {
    vi.useFakeTimers()
    const { loaderState } = renderLoader({ loopProtection: { maxCalls, cooldownMs: 40 } })
    for (let i = 0; i < 4; i++) await loaderState.load()
    expect(loaderState.isCoolingOff).toBe(false)
    await loaderState.load()
    expect(loaderState.isCoolingOff).toBe(true)
    vi.advanceTimersByTime(40)
    expect(loaderState.isCoolingOff).toBe(false)
  }
)

it.each([0, -1, NaN, Infinity])(
  "uses a two-second window for invalid windowMs %s and keeps maxCalls",
  async (windowMs) => {
    vi.useFakeTimers()
    const { loaderState } = renderLoader({ loopProtection: { maxCalls: 2, windowMs } })
    await loaderState.load()
    vi.advanceTimersByTime(2000)
    await loaderState.load()
    expect(loaderState.isCoolingOff).toBe(false)
    vi.advanceTimersByTime(1999)
    await loaderState.load()
    expect(loaderState.isCoolingOff).toBe(true)
  }
)

it.each([0, -1, 0.5, NaN, Infinity, 2 ** 31])(
  "uses a three-second pause for invalid cooldownMs %s and keeps maxCalls",
  async (cooldownMs) => {
    vi.useFakeTimers()
    const { loaderState } = renderLoader({ loopProtection: { maxCalls: 1, cooldownMs } })
    await loaderState.load()
    vi.advanceTimersByTime(2999)
    expect(loaderState.isCoolingOff).toBe(true)
    vi.advanceTimersByTime(1)
    expect(loaderState.isCoolingOff).toBe(false)
  }
)

it("offers retry when an error is reported during a cooldown", async () => {
  vi.useFakeTimers()
  const { loaderState, triggerLoad } = renderLoader({ loopProtection: { maxCalls: 1 } })
  await loaderState.load()
  expect(loaderState.isCoolingOff).toBe(true)
  loaderState.error()
  flushSync()
  expect(document.querySelector(".infinite-cooling-off")).toBeNull()
  document.querySelector<HTMLButtonElement>(".infinite-error__btn")!.click()
  await tick()
  expect(triggerLoad).toHaveBeenCalledTimes(2)
})

it("disposes the previous controller's cooldown even with the same reset version", async () => {
  vi.useFakeTimers()
  const { loaderState: old, props } = renderLoader({ loopProtection: { maxCalls: 1 } })
  await old.load()
  expect(old.isCoolingOff).toBe(true)
  const next = new LoaderState()
  props.loaderState = next
  flushSync()
  expect(vi.getTimerCount()).toBe(0)
  expect(old.isCoolingOff).toBe(false)
  expect(next.canLoad).toBe(true)
  await next.load()
  expect(next.isCoolingOff).toBe(true)
})
