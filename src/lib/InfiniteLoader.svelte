<script lang="ts">
  import { onDestroy, type Snippet } from "svelte"
  import { STATUS, type LoaderState } from "./loaderState.svelte.js"

  type InfiniteLoaderProps = {
    class?: string
    triggerLoad: () => Promise<void>
    loopTimeout?: number
    loopDetectionTimeout?: number
    loopMaxCalls?: number
    intersectionOptions?: IntersectionObserverInit
    loaderState: LoaderState
    children: Snippet
    loading?: Snippet
    noResults?: Snippet
    noData?: Snippet
    coolingOff?: Snippet
    error?: Snippet<[() => Promise<void>]>
    unstyled?: boolean
  }

  const {
    class: className,
    triggerLoad,
    loopTimeout = 3000,
    loopDetectionTimeout = 2000,
    loopMaxCalls = 5,
    intersectionOptions = {},
    loaderState,
    children,
    loading: loadingSnippet,
    noResults: noResultsSnippet,
    noData: noDataSnippet,
    coolingOff: coolingOffSnippet,
    error: errorSnippet,
    unstyled = false
  }: InfiniteLoaderProps = $props()

  let pending = $state(false)
  let coolingOff = $state(false)
  let loadTimes: number[] = []
  let coolingOffTimer: ReturnType<typeof setTimeout> | undefined
  let destroyed = false

  const showLoading = $derived(loaderState.status === STATUS.LOADING)
  const showError = $derived(loaderState.status === STATUS.ERROR)
  const complete = $derived(loaderState.status === STATUS.COMPLETE)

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

  async function attemptLoad() {
    const state = loaderState
    if (
      destroyed ||
      pending ||
      coolingOff ||
      (state.status !== STATUS.READY && state.status !== STATUS.ERROR)
    ) {
      return
    }

    pending = true
    state.status = STATUS.LOADING
    try {
      await triggerLoad()
      if (state.status === STATUS.LOADING) state.loaded()
      if (state === loaderState) trackLoad()
    } catch (error) {
      console.error(error)
      state.error()
    } finally {
      pending = false
    }
  }

  onDestroy(() => {
    destroyed = true
    clearTimeout(coolingOffTimer)
  })

  function observeIntersection(node: HTMLElement) {
    // Re-observe after each load so a short page can still fill the viewport.
    if (pending || coolingOff || loaderState.status !== STATUS.READY) return

    let active = true
    const observer = new IntersectionObserver(
      (entries) => {
        if (active && entries.at(-1)?.isIntersecting) void attemptLoad()
      },
      {
        rootMargin: "0px 0px 200px 0px",
        ...intersectionOptions
      }
    )
    observer.observe(node)

    return () => {
      active = false
      observer.disconnect()
    }
  }
</script>

<div class={["infinite-loader-wrapper", className, { "infinite-loader--unstyled": unstyled }]}>
  {@render children()}

  <div
    class="infinite-intersection-target"
    aria-busy={showLoading}
    aria-live="polite"
    {@attach observeIntersection}
  >
    {#if showLoading}
      {#if loadingSnippet}
        {@render loadingSnippet()}
      {:else}
        <div class="infinite-loading">Loading...</div>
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
    {:else if coolingOff}
      {#if coolingOffSnippet}
        {@render coolingOffSnippet()}
      {:else}
        <div class="infinite-cooling-off">Potential loop detected, please wait.</div>
      {/if}
    {:else if showError}
      {#if errorSnippet}
        {@render errorSnippet(attemptLoad)}
      {:else}
        <div class="infinite-error" role="alert">
          <div class="infinite-error__label">Oops, something went wrong</div>
          <button
            class="infinite-error__btn"
            disabled={pending}
            onclick={attemptLoad}
            type="button"
          >
            Retry
          </button>
        </div>
      {/if}
    {/if}
  </div>
</div>

<style>
  .infinite-loader-wrapper:where(:not(.infinite-loader--unstyled)) {
    width: 100%;

    > .infinite-intersection-target {
      width: 100%;
      min-height: 1px;
      display: flex;
      padding-block: 2rem;
      flex-direction: column;
      align-items: center;
      justify-content: center;

      > :where(.infinite-loading, .infinite-no-results, .infinite-no-data) {
        font-size: 1.5rem;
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

        > .infinite-error__btn {
          color: white;
          background-color: #333;
          padding-inline: 1.5rem;
          padding-block: 0.75rem;
          border-radius: 0.25rem;
          border: none;
          transition: background-color 0.3s;
          line-height: normal;
        }
        > .infinite-error__btn:hover {
          cursor: pointer;
          background-color: #222;
        }
      }
    }
  }
</style>
