import { onDestroy, untrack } from "svelte"

// Reset must cancel work before an already queued response can run.
const cancelOnReset = new WeakMap<LoaderState, () => void>()

export const STATUS = {
  READY: "READY",
  LOADING: "LOADING",
  COMPLETE: "COMPLETE",
  ERROR: "ERROR"
} as const

export type LoadHandler = (state: LoaderState, signal: AbortSignal) => Promise<void>

export class LoaderState {
  #resetVersion = $state(0)
  isFirstLoad = $state(true)
  #status = $state<keyof typeof STATUS>(STATUS.READY)
  #cause = $state.raw<unknown>()

  get status() {
    return this.#status
  }
  set status(value: keyof typeof STATUS) {
    this.#status = value
    if (value !== STATUS.ERROR) this.#cause = undefined
  }

  /** Reports READY even if a callback called loaded() before settling. */
  get isReady() {
    return this.status === STATUS.READY
  }

  get isLoading() {
    return this.status === STATUS.LOADING
  }

  get isComplete() {
    return this.status === STATUS.COMPLETE
  }

  get isError() {
    return this.status === STATUS.ERROR
  }

  /** True after a successful page or when seeded with preloaded rows. */
  get hasResults() {
    return !this.isFirstLoad
  }

  /** The current failure, cleared when the loader leaves the error state. */
  get cause() {
    return this.#cause
  }

  constructor({ initiallyLoaded = false } = {}) {
    this.isFirstLoad = !initiallyLoaded
  }

  /** Capture before fetching and compare before writing results to discard stale responses. */
  get resetVersion() {
    return this.#resetVersion
  }

  loaded = () => {
    if (this.isFirstLoad) this.isFirstLoad = false
    this.status = STATUS.READY
  }
  complete = () => {
    this.status = STATUS.COMPLETE
  }
  reset = () => {
    this.#resetVersion = untrack(() => this.#resetVersion) + 1
    this.isFirstLoad = true
    this.status = STATUS.READY
    const cancel = cancelOnReset.get(this)
    if (cancel) untrack(cancel)
  }
  /** Pause loading and optionally provide a cause to the error snippet. */
  error = (cause?: unknown) => {
    this.#cause = cause
    this.status = STATUS.ERROR
  }
}

// One request owner per mounted loader. Status alone cannot tell us whether
// a callback has settled, since it can call loaded() before its last await.
export function createRequests(getState: () => LoaderState) {
  let active = $state.raw<{ state: LoaderState; version: number; cancel: () => void }>()
  let destroyed = false

  const pending = $derived(
    active?.state === getState() && active.version === active.state.resetVersion
  )

  $effect.pre(() => {
    const state = getState()
    const version = state.resetVersion
    // A same-event retry can already own the new version.
    untrack(() => {
      if (active && (active.state !== state || active.version !== version)) active.cancel()
    })
  })

  onDestroy(() => {
    destroyed = true
    active?.cancel()
  })

  async function run(
    load: LoadHandler,
    afterLoad: (isCurrent: () => boolean) => void | Promise<void>,
    cleanup?: () => void
  ) {
    const state = getState()
    const version = state.resetVersion
    active?.cancel()
    const controller = new AbortController()
    const request = { state, version, cancel }
    active = request
    cancelOnReset.set(state, cancel)
    const isCurrent = () => active === request && pending

    function finish() {
      if (active !== request) return
      active = undefined
      cancelOnReset.delete(state)
      cleanup?.()
    }

    function cancel() {
      finish()
      if (state.resetVersion === version && state.isLoading) {
        state.status = STATUS.READY
      }
      controller.abort()
    }

    state.status = STATUS.LOADING
    try {
      await load(state, controller.signal)
      if (!isCurrent()) return
      if (state.isLoading) state.loaded()
      const restoration = afterLoad(isCurrent)
      if (restoration) await restoration
    } catch (error) {
      if (!isCurrent()) return
      console.error(error)
      state.error(error)
    } finally {
      finish()
    }
  }

  return {
    get busy() {
      return destroyed || pending
    },
    run
  }
}
