<script lang="ts">
  import { resolve } from "$app/paths"
  import { InfiniteLoader, LoaderState, LoadResult, type LoadHandler } from "#lib"
  import type { PageProps, PageData } from "./$types"
  import logo from "../assets/SvelteLogo.svg"
  import UserCard from "./lib/UserCard.svelte"

  const { data }: PageProps = $props()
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

<main>
  <header>
    <h1><img src={logo} alt="" width="34" height="41" />Svelte Infinite</h1>
    <a
      href="https://github.com/ndom91/svelte-infinite"
      target="_blank"
      rel="noopener"
      aria-label="View source on GitHub"
    >
      <svg width="20" height="20" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path
          d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82A7.65 7.65 0 0 1 8 3.86c.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
        />
      </svg>
      <span>GitHub</span>
    </a>
  </header>

  <div class="summary">
    <strong>{loaderState.isComplete ? "End of list." : "Scroll to load more."}</strong>
    <p>10% of requests fail so you can test retries.</p>
    <span>{allItems.length} / {data.totalCount} loaded</span>
  </div>

  <!-- svelte-ignore a11y_no_noninteractive_tabindex (Keyboard users need to focus the scroll container.) -->
  <section aria-label="Infinite scrolling demo" tabindex="0">
    <InfiniteLoader {loaderState} triggerLoad={loadMore} loopDetectionTimeout={7500} distance={500}>
      {#each allItems as user (user.id)}
        <UserCard {user} />
      {/each}
    </InfiniteLoader>
  </section>
</main>

<style>
  :global(body) {
    background: #f6f6f7;
    color: #242328;
  }

  main {
    --gutter: clamp(1rem, 4vw, 2rem);
    --orange: #ff3e00;
    display: flex;
    flex-direction: column;
    width: min(60rem, 100% - 3rem);
    height: calc(100dvh - 4rem);
    margin: 2rem auto;
    overflow: hidden;
    border-radius: 1rem;
    background: white;
    box-shadow: 0 4px 24px #241c1410;
  }

  header,
  .summary,
  h1,
  a {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  header,
  .summary {
    justify-content: space-between;
    padding-inline: var(--gutter);
  }

  header {
    background: #242328;
    color: white;
    padding-block: 1.25rem;
  }

  h1 {
    font-size: clamp(1.5rem, 4vw, 2rem);
    letter-spacing: -0.035em;
    line-height: 1;
  }

  a {
    min-height: 44px;
    gap: 0.5rem;
    color: inherit;
    text-decoration: none;
    font-weight: 600;
  }

  a:hover {
    color: #ffb59d;
    text-decoration: underline;
    text-decoration-color: var(--orange);
    text-underline-offset: 0.3em;
  }

  :focus-visible {
    outline: 2px solid var(--orange);
    outline-offset: 3px;
  }

  .summary {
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
    overflow-y: auto;
  }

  section:focus-visible {
    outline-offset: -3px;
  }

  section :global(.infinite-spinner) {
    color: var(--orange);
  }

  @media (max-width: 46rem), (max-height: 32rem) {
    main {
      width: 100%;
      height: 100dvh;
      margin: 0;
      border-radius: 0;
      box-shadow: none;
    }

    header,
    .summary {
      padding-block: 0.75rem;
    }

    .summary {
      font-size: 0.9375rem;
    }

    .summary p {
      order: 1;
      width: 100%;
    }
  }

  @media (max-width: 35rem) {
    h1 img {
      width: 26px;
      height: auto;
    }

    a {
      justify-content: center;
      width: 44px;
    }

    a span {
      display: none;
    }
  }
</style>
