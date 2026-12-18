import { untrack } from "svelte"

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
  }
  error = () => {
    this.status = STATUS.ERROR
  }
}
