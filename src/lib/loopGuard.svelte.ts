import type { LoopProtectionOptions } from "./types.js"

// Each automatic controller version gets its own rolling window and timer.
export function createLoopGuard() {
  let times: number[] = []
  let timer: ReturnType<typeof setTimeout> | undefined
  let coolingOff = $state(false)

  return {
    get coolingOff() {
      return coolingOff
    },
    record({ maxCalls, windowMs, cooldownMs }: LoopProtectionOptions) {
      const limit = maxCalls && Number.isSafeInteger(maxCalls) && maxCalls > 0 ? maxCalls : 5
      const duration = windowMs && Number.isFinite(windowMs) && windowMs > 0 ? windowMs : 2000
      const now = performance.now()
      times = times.filter((time) => now - time < duration)
      times.push(now)
      if (times.length < limit) return

      times = []
      coolingOff = true
      clearTimeout(timer)
      // Browsers convert setTimeout delays to signed 32-bit integers.
      const delay =
        typeof cooldownMs === "number" && cooldownMs >= 1 && cooldownMs <= 2_147_483_647
          ? cooldownMs
          : 3000
      timer = setTimeout(() => {
        coolingOff = false
      }, delay)
    },
    dispose() {
      clearTimeout(timer)
    }
  }
}
