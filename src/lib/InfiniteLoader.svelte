<script lang="ts">
  import { onDestroy, tick, untrack, type Snippet } from "svelte"
  import { STATUS, LoaderState, cancelOnReset } from "./loaderState.svelte.js"
  import { findScrollContainer, margins, trackPosition } from "./scroll.js"

  type InfiniteLoaderProps = {
    /** Classes for the wrapper, or the target when used standalone. */
    class?: string
    /** Append at the bottom or right, or prepend at the top or left. */
    direction?: "top" | "bottom" | "left" | "right"
    /** Pause new requests and retries without canceling a pending load. */
    disabled?: boolean
    /** Render a load button instead of observing the scroll position. */
    manual?: boolean
    loadButton?: Snippet<[load: () => Promise<void>, disabled: boolean]>
    /** Changing this value resets a reused controller. A new controller keeps its own state. */
    resetKey?: unknown
    /** Receives the controller and a signal aborted on reset, replacement or unmount. */
    triggerLoad: (state: LoaderState, signal: AbortSignal) => Promise<void>
    loopTimeout?: number
    loopDetectionTimeout?: number
    loopMaxCalls?: number
    /** Detects the nearest scroll container. Set root to null to use the viewport. */
    intersectionOptions?: IntersectionObserverInit
    /** Omit to use a private controller for this component. */
    loaderState?: LoaderState
    /** Seed the private controller when the list already contains rows on mount. */
    initiallyLoaded?: boolean
    /** Omit to render just the target and status UI next to your list. */
    children?: Snippet
    loading?: Snippet
    noResults?: Snippet
    noData?: Snippet
    coolingOff?: Snippet
    /** Retry is unavailable while disabled or the previous callback is still settling. */
    error?: Snippet<[retry: () => Promise<void>, disabled: boolean]>
    unstyled?: boolean
  }

  const {
    class: className,
    direction = "bottom",
    disabled = false,
    manual = false,
    loadButton,
    resetKey,
    triggerLoad,
    loopTimeout = 3000,
    loopDetectionTimeout = 2000,
    loopMaxCalls = 5,
    intersectionOptions = {},
    initiallyLoaded = false,
    loaderState = new LoaderState({ initiallyLoaded }),
    children,
    loading: loadingSnippet,
    noResults: noResultsSnippet,
    noData: noDataSnippet,
    coolingOff: coolingOffSnippet,
    error: errorSnippet,
    unstyled = false
  }: InfiniteLoaderProps = $props()

  let targetNode: HTMLDivElement
  let defaultButton = $state<HTMLButtonElement>()
  let request = $state.raw<{
    state: LoaderState
    version: number
    controller: AbortController
    position?: ReturnType<typeof trackPosition>
  }>()
  const pending = $derived(
    request?.state === loaderState && request.version === loaderState.resetVersion
  )
  let coolingOff = $state(false)
  let loadTimes: number[] = []
  let coolingOffTimer: ReturnType<typeof setTimeout> | undefined
  let destroyed = false

  const showLoading = $derived(loaderState.status === STATUS.LOADING)
  const showError = $derived(loaderState.status === STATUS.ERROR)
  const complete = $derived(loaderState.status === STATUS.COMPLETE)
  const horizontal = $derived(direction === "left" || direction === "right")
  const prepend = $derived(direction === "top" || direction === "left")

  let previousKey = untrack(() => resetKey)
  let previousState = untrack(() => loaderState)
  $effect.pre(() => {
    // Navigation can supply a preloaded controller and a new key in the same update.
    if (previousState === loaderState && !Object.is(previousKey, resetKey)) loaderState.reset()
    previousState = loaderState
    previousKey = resetKey
  })

  $effect.pre(() => {
    if (manual) {
      clearTimeout(coolingOffTimer)
      coolingOff = false
      loadTimes = []
    }
  })

  // Reset even when the controller was already READY or a request is still in flight.
  $effect.pre(() => {
    const state = loaderState
    const version = state.resetVersion
    coolingOff = false
    loadTimes = []
    // A retry can already belong to this version when the effect runs.
    untrack(() => {
      if (request && (request.state !== state || request.version !== version)) cancelRequest()
    })
    return () => clearTimeout(coolingOffTimer)
  })

  function clearRequest() {
    if (!request) return
    cancelOnReset.delete(request.state)
    request.position?.stop()
    request = undefined
  }

  function cancelRequest() {
    if (!request) return
    const { state, version, controller } = request
    clearRequest()
    if (state.resetVersion === version && state.status === STATUS.LOADING) {
      state.status = STATUS.READY
    }
    controller.abort()
  }

  function trackLoad() {
    if (destroyed || loaderState.status !== STATUS.READY) return

    const now = performance.now()
    loadTimes = loadTimes.filter((time) => now - time < loopDetectionTimeout)
    loadTimes.push(now)
    if (loadTimes.length >= loopMaxCalls) {
      loadTimes = []
      coolingOff = true
      coolingOffTimer = setTimeout(() => {
        coolingOff = false
      }, loopTimeout)
    }
  }

  function resolveRoot(node: Element) {
    return intersectionOptions.root === undefined
      ? findScrollContainer(node, horizontal)
      : intersectionOptions.root
  }

  async function attemptLoad() {
    const state = loaderState
    if (
      destroyed ||
      disabled ||
      pending ||
      (!manual && coolingOff && !showError) ||
      (state.status !== STATUS.READY && state.status !== STATUS.ERROR)
    ) {
      return
    }

    const version = state.resetVersion
    cancelRequest()
    const automatic = !manual
    const edge = direction
    const position = prepend
      ? trackPosition(targetNode, resolveRoot(targetNode) ?? document, horizontal)
      : undefined
    const controller = new AbortController()
    const current = { state, version, position, controller }
    request = current
    cancelOnReset.set(state, cancelRequest)
    const isCurrent = () => !destroyed && request === current && pending
    state.status = STATUS.LOADING
    try {
      await triggerLoad(state, controller.signal)
      if (!isCurrent()) return
      if (state.status === STATUS.LOADING) state.loaded()
      if (automatic && !manual) trackLoad()
      if (position && !showError) {
        await tick()
        if (
          isCurrent() &&
          direction === edge &&
          position.scroller === (resolveRoot(targetNode) ?? document)
        ) {
          position.restore()
        }
      }
    } catch (error) {
      if (!isCurrent()) return
      console.error(error)
      state.error()
    } finally {
      if (request === current) clearRequest()
    }
  }

  async function activateButton() {
    // Keep focus at the loading edge while the button is replaced by status UI.
    const target = targetNode
    const focused = document.activeElement === defaultButton
    if (focused) target.focus({ preventScroll: true })
    await attemptLoad()
    await tick()
    if (focused && document.activeElement === target && target === targetNode) {
      defaultButton?.focus({ preventScroll: true })
    }
  }

  onDestroy(() => {
    destroyed = true
    cancelRequest()
  })

  function observeIntersection(node: HTMLElement) {
    // Re-observe after each load so a short page can still fill the viewport.
    if (manual || disabled || pending || coolingOff || loaderState.status !== STATUS.READY) return

    const state = loaderState
    const version = state.resetVersion
    let active = true
    const observer = new IntersectionObserver(
      (entries) => {
        if (
          active &&
          !manual &&
          state === loaderState &&
          version === state.resetVersion &&
          state.status === STATUS.READY &&
          entries.at(-1)?.isIntersecting
        ) {
          void attemptLoad()
        }
      },
      {
        rootMargin: margins[direction],
        ...intersectionOptions,
        root: resolveRoot(node)
      }
    )
    observer.observe(node)

    return () => {
      active = false
      observer.disconnect()
    }
  }
</script>

{#snippet target()}
  <div
    bind:this={targetNode}
    class={[
      "infinite-intersection-target",
      !children && className,
      { "infinite-loader--unstyled": unstyled, "infinite-loader--horizontal": horizontal }
    ]}
    tabindex="-1"
    aria-busy={showLoading}
    aria-live="polite"
    {@attach observeIntersection}
  >
    {#if showLoading}
      {#if loadingSnippet}
        {@render loadingSnippet()}
      {:else}
        <div class="infinite-loading">
          {#if !unstyled}
            <span class="infinite-spinner" aria-hidden="true"></span>
          {/if}
          Loading...
        </div>
      {/if}
    {:else if complete && loaderState.isFirstLoad}
      {#if noResultsSnippet}
        {@render noResultsSnippet()}
      {:else}
        <div class="infinite-no-results">No results</div>
      {/if}
    {:else if complete}
      {#if noDataSnippet}
        {@render noDataSnippet()}
      {:else}
        <div class="infinite-no-data">No more data</div>
      {/if}
    {:else if coolingOff && !manual && !showError}
      {#if coolingOffSnippet}
        {@render coolingOffSnippet()}
      {:else}
        <div class="infinite-cooling-off">Potential loop detected, please wait.</div>
      {/if}
    {:else if showError}
      {#if errorSnippet}
        {@render errorSnippet(attemptLoad, disabled || pending)}
      {:else}
        <div class="infinite-error" role="alert">
          <div class="infinite-error__label">Oops, something went wrong</div>
          <button
            class="infinite-error__btn"
            disabled={disabled || pending}
            bind:this={defaultButton}
            onclick={activateButton}
            type="button"
          >
            Retry
          </button>
        </div>
      {/if}
    {:else if manual}
      {#if loadButton}
        {@render loadButton(attemptLoad, disabled || pending)}
      {:else}
        <button
          class="infinite-load-more"
          type="button"
          disabled={disabled || pending}
          bind:this={defaultButton}
          onclick={activateButton}
        >
          Load more
        </button>
      {/if}
    {/if}
  </div>
{/snippet}

{#if children}
  <div
    class={[
      "infinite-loader-wrapper",
      className,
      { "infinite-loader--unstyled": unstyled, "infinite-loader--horizontal": horizontal }
    ]}
  >
    {#if prepend}
      {@render target()}
    {/if}
    {@render children()}
    {#if !prepend}
      {@render target()}
    {/if}
  </div>
{:else}
  {@render target()}
{/if}

<style>
  .infinite-loader-wrapper:where(:not(.infinite-loader--unstyled)) {
    width: 100%;

    &.infinite-loader--horizontal {
      display: flex;
      width: max-content;
      min-width: 100%;

      &:dir(rtl) {
        flex-direction: row-reverse;
      }
    }
  }

  .infinite-intersection-target:where(:not(.infinite-loader--unstyled)) {
    width: 100%;
    min-height: 1px;
    display: flex;
    padding-block: 2rem;
    flex-direction: column;
    align-items: center;
    justify-content: center;

    &.infinite-loader--horizontal {
      width: auto;
      min-width: 1px;
      flex: none;
      padding: 0 2rem;
    }

    > :where(.infinite-loading, .infinite-no-results, .infinite-no-data) {
      font-size: 1.5rem;
    }

    > .infinite-loading {
      display: flex;
      align-items: center;
      gap: 0.5em;
    }

    .infinite-spinner {
      width: 0.85em;
      aspect-ratio: 1;
      border: 0.12em solid currentColor;
      border-inline-end-color: transparent;
      border-radius: 50%;

      @media (prefers-reduced-motion: no-preference) {
        animation: spin 0.8s linear infinite;
      }
    }

    > :where(.infinite-cooling-off) {
      font-size: 1.25rem;
    }

    > :where(.infinite-error) {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      font-size: 1.5rem;
      margin-block: 1rem;

      > .infinite-error__label {
        color: crimson;
      }
    }

    :is(.infinite-error__btn, .infinite-load-more) {
      color: white;
      background-color: #333;
      padding-inline: 1.5rem;
      padding-block: 0.75rem;
      border-radius: 0.25rem;
      border: none;
      transition: background-color 0.3s;
      line-height: normal;
      &:enabled:hover {
        cursor: pointer;
        background-color: #222;
      }
      &:disabled {
        opacity: 0.6;
      }
    }
  }

  @keyframes spin {
    to {
      transform: rotate(1turn);
    }
  }
</style>
