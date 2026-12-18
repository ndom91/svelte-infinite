<script lang="ts">
  import { resolve } from "$app/paths"
  import { InfiniteLoader, LoaderState, LoadResult, type LoadHandler } from "#lib"
  import type { PageData } from "../$types"
  import UserCard from "./UserCard.svelte"

  const hints = {
    Feed: "Scroll to load more.",
    Chat: "Scroll up for older messages.",
    Cards: "Scroll right.",
    Manual: "Scroll down and click Load more."
  }
  const { data, mode }: { data: PageData; mode: keyof typeof hints } = $props()
  const chat = $derived(mode === "Chat")
  const cards = $derived(mode === "Cards")
  let scroller: HTMLElement

  function startAtLatest(node: HTMLElement) {
    if (chat) node.scrollTop = node.scrollHeight
  }

  function scrollCards(direction: number) {
    scroller.scrollBy({ left: direction * scroller.clientWidth * 0.8 })
  }

  let allItems = $derived(data.items)
  const loaderState = $derived.by(() => {
    const state = new LoaderState({ initiallyLoaded: data.items.length > 0 })
    if (data.items.length >= data.totalCount) state.complete()
    return state
  })

  const loadMore: LoadHandler = async (state, signal) => {
    const response = await fetch(`${resolve("/api/data")}?skip=${allItems.length}`, { signal })
    if (signal.aborted) return
    if (!response.ok) {
      state.error()
      return
    }

    const { items, totalCount }: PageData = await response.json()
    if (signal.aborted) return
    if (!items.length) return LoadResult.empty
    allItems = [...allItems, ...items]
    return allItems.length >= totalCount ? LoadResult.complete : LoadResult.loaded
  }
</script>

<div class="summary">
  <strong>{loaderState.isComplete ? "End of list." : hints[mode]}</strong>
  {#if cards}
    <div class="arrows">
      {#each [-1, 1] as step (step)}
        <button
          type="button"
          aria-label={step === 1 ? "Scroll right" : "Scroll left"}
          onclick={() => scrollCards(step)}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            aria-hidden="true"
          >
            <path d="M7 4l6 6-6 6" />
          </svg>
        </button>
      {/each}
    </div>
  {/if}
  <p>10% of requests fail so you can test retries.</p>
  <span>{allItems.length} / {data.totalCount} loaded</span>
</div>

<!-- svelte-ignore a11y_no_noninteractive_tabindex (Keyboard users need to focus the scroll container.) -->
<section
  bind:this={scroller}
  {@attach startAtLatest}
  class:cards
  aria-label="Infinite scrolling demo"
  tabindex="0"
>
  <InfiniteLoader
    {loaderState}
    triggerLoad={loadMore}
    direction={chat ? "top" : cards ? "right" : "bottom"}
    manual={mode === "Manual"}
    messages={{ error: "Could not load the next page.", retry: "Try again" }}
    loopProtection={{ windowMs: 7500 }}
    distance={500}
  >
    {#each chat ? allItems.toReversed() : allItems as user (user.id)}
      <UserCard {user} {chat} {cards} />
    {/each}
  </InfiniteLoader>
</section>

<style>
  .summary {
    display: flex;
    align-items: center;
    padding-inline: var(--gutter);
    gap: 0.375rem;
    flex-wrap: wrap;
    padding-block: 1rem;
    background: #fff5f0;
    border-bottom: 1px solid #f6dfd5;
    color: #573b31;
  }

  strong {
    color: #b22f00;
  }

  .summary span {
    margin-left: auto;
    white-space: nowrap;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  section {
    overflow: auto;
  }

  section:focus-visible {
    outline: 2px solid var(--orange);
    outline-offset: -3px;
  }

  section :global(.infinite-spinner) {
    color: var(--orange);
  }

  .arrows {
    display: flex;
    gap: 0.25rem;
    margin-inline: 0.25rem;
  }

  button {
    padding: 0.5rem;
    background: white;
    color: inherit;
    border: 1px solid #e2c6bb;
    border-radius: 0.5rem;
    cursor: pointer;
  }

  button:first-child svg {
    transform: rotate(180deg);
  }

  button:hover {
    border-color: var(--orange);
  }

  .cards {
    margin-block: auto;
    padding: 1rem var(--gutter);
  }

  @media (max-width: 46rem), (max-height: 32rem) {
    .summary {
      font-size: 0.9375rem;
      padding-block: 0.75rem;
    }
    .summary p {
      order: 1;
      width: 100%;
    }
  }
</style>
