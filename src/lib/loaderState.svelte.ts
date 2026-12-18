import { untrack } from "svelte"

// Reset must cancel work before an already queued response can run.
export const cancelOnReset = new WeakMap<LoaderState, () => void>()

export const STATUS = {
  READY: "READY",
  LOADING: "LOADING",
  COMPLETE: "COMPLETE",
  ERROR: "ERROR"
} as const

export class LoaderState {
  #resetVersion = $state(0)
  isFirstLoad = $state(true)
  status = $state<keyof typeof STATUS>(STATUS.READY)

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
  error = () => {
    this.status = STATUS.ERROR
  }
}
