import { expect, it } from "vitest"
import { normalizeLoopProtection } from "./loopGuard.svelte.js"

it("defaults missing loop limits independently", () => {
  expect(normalizeLoopProtection({})).toEqual({ maxCalls: 5, windowMs: 2000, cooldownMs: 3000 })
  expect(normalizeLoopProtection({ maxCalls: 1.5, windowMs: 0.5, cooldownMs: 1 })).toEqual({
    maxCalls: 5,
    windowMs: 0.5,
    cooldownMs: 1
  })
})

it("accepts the largest safe call count and browser timeout", () => {
  const limits = { maxCalls: Number.MAX_SAFE_INTEGER, windowMs: 1, cooldownMs: 2_147_483_647 }
  expect(normalizeLoopProtection(limits)).toEqual(limits)
})
