<script module lang="ts">
  import type { LoaderMessages } from "./types.js"

  const defaults: Required<LoaderMessages> = {
    loading: "Loading...",
    noResults: "No results",
    noData: "No more data",
    coolingOff: "Potential loop detected, please wait.",
    error: "Oops, something went wrong",
    retry: "Retry",
    loadMore: "Load more"
  }
</script>

<script lang="ts">
  import { tick, untrack } from "svelte"
  import { LoaderState, connectLoader, createRequests } from "./loaderState.svelte.js"
  import { createLoopGuard } from "./loopGuard.svelte.js"
  import { directions, findScrollContainer, loadingMargin, trackPosition } from "./scroll.js"
  import type { InfiniteLoaderProps } from "./types.js"

  const {
    class: className,
    direction = "bottom",
    distance,
    disabled = false,
    manual = false,
    loadButton,
    resetKey,
    triggerLoad,
    loopProtection,
    intersectionOptions = {},
    initiallyLoaded = false,
    // A reactive row count seeds the private controller only once.
    loaderState = new LoaderState({ initiallyLoaded: untrack(() => initiallyLoaded) }),
    messages = {},
    children,
    loading: loadingSnippet,
    noResults: noResultsSnippet,
    noData: noDataSnippet,
    coolingOff: coolingOffSnippet,
    error: errorSnippet,
    unstyled = false
  }: InfiniteLoaderProps = $props()

  function message(key: keyof LoaderMessages) {
    return messages[key]?.trim() || defaults[key]
  }

  let targetNode: HTMLDivElement
  let defaultButton = $state<HTMLButtonElement>()
  const requests = createRequests(() => loaderState)
  // Updating the limits must not erase the current window or restart a cooldown.
  const protect = $derived(!manual && loopProtection !== false)
  const loop = $derived.by(() => {
    void loaderState.resetVersion
    return protect ? createLoopGuard() : undefined
  })
  $effect.pre(() => loop?.dispose)

  connectLoader({
    getState: () => loaderState,
    attemptLoad,
    canLoad,
    pending: () => requests.busy,
    coolingOff: () => loop?.coolingOff ?? false
  })

  const { horizontal, prepend } = $derived(directions[direction])

  let previousKey = untrack(() => resetKey)
  let previousState = untrack(() => loaderState)
  $effect.pre(() => {
    // Navigation can supply a preloaded controller and a new key in the same update.
    if (previousState === loaderState && !Object.is(previousKey, resetKey)) loaderState.reset()
    previousState = loaderState
    previousKey = resetKey
  })

  function resolveRoot(node: Element) {
    return intersectionOptions.root === undefined
      ? findScrollContainer(node, horizontal)
      : intersectionOptions.root
  }

  function canLoad() {
    if (disabled || requests.busy) return false
    return loaderState.isError || (loaderState.isReady && !loop?.coolingOff)
  }

  function canObserve() {
    return !manual && !loaderState.isError && canLoad()
  }

  // Saved snippet actions survive resets, but must never load a replacement list.
  const snippetAction = $derived.by(() => {
    const state = loaderState
    return async () => {
      if (state === loaderState) await attemptLoad()
    }
  })

  async function attemptLoad() {
    if (!canLoad()) return

    const guard = loop
    const edge = direction
    const position = prepend
      ? trackPosition(targetNode, resolveRoot(targetNode) ?? document, horizontal)
      : undefined
    await requests.run(
      triggerLoad,
      (isCurrent) => {
        if (guard && guard === loop && loaderState.isReady) {
          guard.record(loopProtection || {})
        }
        if (!position || loaderState.isError) return
        return tick().then(() => {
          if (
            isCurrent() &&
            direction === edge &&
            position.scroller === (resolveRoot(targetNode) ?? document)
          ) {
            position.restore()
          }
        })
      },
      position?.stop
    )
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

  function observeIntersection(node: HTMLElement) {
    // Re-observe after each load so a short page can still fill the viewport.
    if (!canObserve()) return

    const state = loaderState
    const version = state.resetVersion
    let active = true
    const observer = new IntersectionObserver(
      (entries) => {
        if (
          active &&
          canObserve() &&
          state === loaderState &&
          version === state.resetVersion &&
          entries.at(-1)?.isIntersecting
        ) {
          void attemptLoad()
        }
      },
      {
        ...intersectionOptions,
        rootMargin: intersectionOptions.rootMargin ?? loadingMargin(direction, distance),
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
    aria-busy={loaderState.isLoading}
    aria-live="polite"
    {@attach observeIntersection}
  >
    {#if loaderState.isLoading}
      {#if loadingSnippet}
        {@render loadingSnippet()}
      {:else}
        <div class="infinite-loading">
          {#if !unstyled}
            <span class="infinite-spinner" aria-hidden="true"></span>
          {/if}
          {message("loading")}
        </div>
      {/if}
    {:else if loaderState.isComplete && !loaderState.hasResults}
      {#if noResultsSnippet}
        {@render noResultsSnippet()}
      {:else}
        <div class="infinite-no-results">{message("noResults")}</div>
      {/if}
    {:else if loaderState.isComplete}
      {#if noDataSnippet}
        {@render noDataSnippet()}
      {:else}
        <div class="infinite-no-data">{message("noData")}</div>
      {/if}
    {:else if loop?.coolingOff && !loaderState.isError}
      {#if coolingOffSnippet}
        {@render coolingOffSnippet()}
      {:else}
        <div class="infinite-cooling-off">
          {message("coolingOff")}
        </div>
      {/if}
    {:else if loaderState.isError}
      {#if errorSnippet}
        {@render errorSnippet(snippetAction, !canLoad(), loaderState.cause)}
      {:else}
        <div class="infinite-error" role="alert">
          <div class="infinite-error__label">
            {message("error")}
          </div>
          <button
            class="infinite-error__btn"
            disabled={!canLoad()}
            bind:this={defaultButton}
            onclick={activateButton}
            type="button"
          >
            {message("retry")}
          </button>
        </div>
      {/if}
    {:else if manual}
      {#if loadButton}
        {@render loadButton(snippetAction, !canLoad())}
      {:else}
        <button
          class="infinite-load-more"
          type="button"
          disabled={!canLoad()}
          bind:this={defaultButton}
          onclick={activateButton}
        >
          {message("loadMore")}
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
