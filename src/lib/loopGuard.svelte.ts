// Each automatic controller version gets its own rolling window and timer.
export function createLoopGuard() {
  let times: number[] = []
  let timer: ReturnType<typeof setTimeout> | undefined
  let coolingOff = $state(false)

  return {
    get coolingOff() {
      return coolingOff
    },
    record(maxCalls: number, windowMs: number, cooldownMs: number) {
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
