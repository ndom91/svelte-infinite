import { onDestroy, untrack } from "svelte"
import { SvelteMap } from "svelte/reactivity"

// Reset must cancel work before an already queued response can run.
const requests = new WeakMap<LoaderState, { cancel: () => void; loading: boolean }>()

type Controls = {
  getState: () => LoaderState
  attemptLoad: () => Promise<void>
  canAttemptLoad: () => boolean
  pending: () => boolean
  coolingOff: () => boolean
}

// Register only on the client. A retained controller must never operate its replacement.
const mounted = new SvelteMap<LoaderState, Controls>()

export function connectLoader(controls: Controls) {
  $effect(() => {
    const state = controls.getState()
    mounted.set(state, controls)
    return () => {
      if (mounted.get(state) === controls) mounted.delete(state)
    }
  })
}

export const STATUS = {
  READY: "READY",
  LOADING: "LOADING",
  COMPLETE: "COMPLETE",
  ERROR: "ERROR"
} as const

declare const resultBrand: unique symbol
/** A page outcome returned by a load handler. Use the constants on LoadResult. */
export type LoadResult = symbol & { readonly [resultBrand]: true }

// Keep outcomes distinct from application data, even across copies of the package.
export const LoadResult = Object.freeze({
  /** A successful page. Continue loading as needed. This is also the default. */
  loaded: Symbol.for("svelte-infinite.loaded") as LoadResult,
  /** No new items. Stop loading and preserve any previous results. */
  empty: Symbol.for("svelte-infinite.empty") as LoadResult,
  /** A nonempty final page. Stop loading and count the new items as results. */
  lastPage: Symbol.for("svelte-infinite.complete") as LoadResult
})

/**
 * Load one page synchronously or asynchronously. Callbacks may omit trailing arguments.
 * Thrown or rejected errors become state.cause without logging or rethrowing.
 * @param state The list controller, shared across requests.
 * @param signal Aborted on reset, replacement or unmount. Check it before applying late responses.
 * @returns A LoadResult or nothing for success. Canceled requests have their results ignored.
 */
export type LoadHandler = (
  state: LoaderState,
  signal: AbortSignal
) => void | LoadResult | Promise<void | LoadResult>

// Only the request manager can start loading or cancel without resetting history.
let setRequestStatus: (state: LoaderState, status: "READY" | "LOADING") => void

/** Reactive state for a single list. Create a separate instance for each loader. */
export class LoaderState {
  #resetVersion = $state(0)
  #isFirstLoad = $state(true)
  #status = $state<keyof typeof STATUS>(STATUS.READY)
  #cause = $state.raw<unknown>()

  static {
    setRequestStatus = (state, status) => state.#setStatus(status)
  }

  /** Read-only loading status. Use the controller methods to transition between states. */
  get status() {
    return this.#status
  }

  #setStatus(value: keyof typeof STATUS) {
    this.#status = value
    // A teardown can see the previous reactive status during a same-batch unmount.
    const request = requests.get(this)
    if (request) request.loading = value === STATUS.LOADING
    if (value !== STATUS.ERROR) this.#cause = undefined
  }

  /** Reports READY even if a callback called loaded() before settling. */
  get isReady() {
    return this.status === STATUS.READY
  }

  /** True while the controller reports LOADING. */
  get isLoading() {
    return this.status === STATUS.LOADING
  }

  get #controls() {
    const controls = mounted.get(this)
    return controls?.getState() === this ? controls : undefined
  }

  /** True until the active request finishes, even after an early loaded() or error(). */
  get isPending() {
    return this.#controls?.pending() ?? false
  }

  /** True during an automatic loop protection pause. */
  get isCoolingOff() {
    return this.#controls?.coolingOff() ?? false
  }

  /** Whether load() can start a page now. False until mounted. */
  get canLoad() {
    return this.isReady && (this.#controls?.canAttemptLoad() ?? false)
  }

  /** Whether retry() can retry a failed page now. False until mounted. */
  get canRetry() {
    return this.isError && (this.#controls?.canAttemptLoad() ?? false)
  }

  /** Request a page from a ready loader in either mode. Ignored when unavailable. */
  load = async () => {
    await untrack(() => this.isReady && this.#controls?.attemptLoad())
  }

  /** Retry a failed page. Ignored when unavailable or when there is no error. */
  retry = async () => {
    await untrack(() => this.isError && this.#controls?.attemptLoad())
  }

  /** True when the end of the list has been reached. */
  get isComplete() {
    return this.status === STATUS.COMPLETE
  }

  /** True while waiting for retry or reset after a failure. */
  get isError() {
    return this.status === STATUS.ERROR
  }

  /** True until the first successful page, unless initialized with preloaded rows. */
  get isFirstLoad() {
    return this.#isFirstLoad
  }

  /** True after a successful page or when seeded with preloaded rows. */
  get hasResults() {
    return !this.isFirstLoad
  }

  /** The current failure, cleared when the loader leaves the error state. */
  get cause() {
    return this.#cause
  }

  /** Set initiallyLoaded to true for preloaded rows. It defaults to false and resets clear it. */
  constructor({ initiallyLoaded = false } = {}) {
    this.#isFirstLoad = !initiallyLoaded
  }

  /** Capture before fetching and compare before writing results to discard stale responses. */
  get resetVersion() {
    return this.#resetVersion
  }

  /** Mark a successful page. Pass { complete: true } when it contains the final items. */
  loaded: {
    (): void
    (options: { complete: boolean }): void
  } = (options?: { complete: boolean }) => {
    this.#isFirstLoad = false
    this.#setStatus(options?.complete === true ? STATUS.COMPLETE : STATUS.READY)
  }

  /** Stop loading without marking a new page successful. Preserves earlier results. */
  complete = () => {
    this.#setStatus(STATUS.COMPLETE)
  }

  /** Abort pending work and start a fresh list. Clear your own items and cursor separately. */
  reset = () => {
    this.#resetVersion = untrack(() => this.#resetVersion) + 1
    this.#isFirstLoad = true
    this.#setStatus(STATUS.READY)
    const cancel = requests.get(this)?.cancel
    if (cancel) untrack(cancel)
  }

  /** Pause loading and optionally provide a cause to the error snippet. */
  error = (cause?: unknown) => {
    this.#cause = cause
    this.#setStatus(STATUS.ERROR)
  }
}

// One request owner per mounted loader. Status alone cannot tell us whether
// a callback has settled, since it can call loaded() before its last await.
export function createRequests(getState: () => LoaderState) {
  // Keep the live cancellation handle outside Svelte's teardown snapshot.
  let cancelActive: (() => void) | undefined
  let owner = $state.raw<LoaderState>()
  let destroyed = false

  $effect.pre(() => {
    const state = getState()
    untrack(() => {
      if (owner !== state) cancelActive?.()
    })
  })

  onDestroy(() => {
    destroyed = true
    cancelActive?.()
  })

  async function run(
    load: LoadHandler,
    afterLoad: (isCurrent: () => boolean) => void | Promise<void>,
    cleanup?: () => void
  ) {
    const state = getState()
    const version = state.resetVersion
    cancelActive?.()
    const controller = new AbortController()
    const request = { cancel, loading: true }
    cancelActive = cancel
    owner = state
    requests.set(state, request)
    const isCurrent = () =>
      cancelActive === cancel && getState() === state && state.resetVersion === version

    function finish() {
      if (cancelActive !== cancel) return
      cancelActive = undefined
      owner = undefined
      if (requests.get(state) === request) requests.delete(state)
      cleanup?.()
    }

    function cancel() {
      const clearLoading = request.loading && requests.get(state) === request
      finish()
      if (clearLoading) {
        setRequestStatus(state, STATUS.READY)
      }
      controller.abort()
    }

    setRequestStatus(state, STATUS.LOADING)
    try {
      const result = await load(state, controller.signal)
      if (!isCurrent()) return
      if (state.isLoading) {
        if (result === LoadResult.empty) state.complete()
        else if (result === LoadResult.lastPage) state.loaded({ complete: true })
        else state.loaded()
      }
      const restoration = afterLoad(isCurrent)
      if (restoration) await restoration
    } catch (error) {
      if (!isCurrent()) return
      state.error(error)
    } finally {
      finish()
    }
  }

  return {
    get busy() {
      return destroyed || owner === getState()
    },
    run
  }
}
