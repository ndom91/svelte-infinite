import type { LoopProtectionOptions } from "./types.js"

export function normalizeLoopProtection({
  maxCalls,
  windowMs,
  cooldownMs
}: LoopProtectionOptions): Required<LoopProtectionOptions> {
  return {
    maxCalls: maxCalls && Number.isSafeInteger(maxCalls) && maxCalls > 0 ? maxCalls : 5,
    windowMs: windowMs && Number.isFinite(windowMs) && windowMs > 0 ? windowMs : 2000,
    // Browsers convert setTimeout delays to signed 32-bit integers.
    cooldownMs:
      typeof cooldownMs === "number" && cooldownMs >= 1 && cooldownMs <= 2_147_483_647
        ? cooldownMs
        : 3000
  }
}

// Each automatic controller version gets its own rolling window and timer.
export function createLoopGuard() {
  let times: number[] = []
  let timer: ReturnType<typeof setTimeout> | undefined
  let coolingOff = $state(false)

  return {
    get coolingOff() {
      return coolingOff
    },
    record(options: LoopProtectionOptions) {
      const { maxCalls, windowMs, cooldownMs } = normalizeLoopProtection(options)
      const now = performance.now()
      times = times.filter((time) => now - time < windowMs)
      times.push(now)
      if (times.length < maxCalls) return

      times = []
      coolingOff = true
      clearTimeout(timer)
      timer = setTimeout(() => {
        coolingOff = false
      }, cooldownMs)
    },
    dispose() {
      clearTimeout(timer)
    }
  }
}
