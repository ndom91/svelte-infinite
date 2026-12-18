/** Settings for automatic loop detection and cooldowns. */
export type LoopProtectionOptions = {
  /** Successful loads that trigger a pause. Defaults to 5. */
  maxCalls?: number
  /** Rolling window in milliseconds. Defaults to 2000. */
  windowMs?: number
  /** Pause in milliseconds before rechecking the target. Defaults to 3000. */
  cooldownMs?: number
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
    record({ maxCalls = 5, windowMs = 2000, cooldownMs = 3000 }: LoopProtectionOptions) {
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
