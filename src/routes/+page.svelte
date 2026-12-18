<script lang="ts">
  import { resolve } from "$app/paths"
  import { InfiniteLoader, LoaderState } from "#lib"
  import type { PageProps, PageData } from "./$types"
  import UserCard from "./lib/UserCard.svelte"

  const { data }: PageProps = $props()
  let allItems = $derived(data.items)
  const loaderState = $derived.by(() => {
    const state = new LoaderState()
    if (data.items.length) state.loaded()
    if (data.items.length >= data.totalCount) state.complete()
    return state
  })
  let rootElement = $state<HTMLElement>()

  async function loadMore() {
    const state = loaderState
    const response = await fetch(`${resolve("/api/data")}?skip=${allItems.length}`)
    if (!response.ok) {
      state.error()
      return
    }

    const { items, totalCount }: PageData = await response.json()
    if (state !== loaderState) return
    allItems = [...allItems, ...items]
    if (!items.length || allItems.length >= totalCount) state.complete()
    else state.loaded()
  }
</script>

<main class="container">
  <nav>
    <h1>Svelte Infinite</h1>
  </nav>
  <!--
    This '.content' element is my IntersectionObserver root because it is the
    element which has the 'overflow-y: scroll' property on it.
  -->
  <div class="content" bind:this={rootElement}>
    <p>
      <span><strong>Instructions</strong>: Just keep scrolling.</span>
      <span>
        <strong>Warning</strong>: 10% of requests will <span class="warning-text">fail</span>
      </span>
    </p>
    <InfiniteLoader
      {loaderState}
      triggerLoad={loadMore}
      loopDetectionTimeout={7500}
      intersectionOptions={{ root: rootElement, rootMargin: "0px 0px 500px 0px" }}
    >
      {#each allItems as user (user.id)}
        <UserCard {user} />
      {/each}
      {#snippet loading()}
        <span style="font-size: 1.25rem">Artificially waiting...</span>
      {/snippet}
    </InfiniteLoader>
  </div>
</main>

<style>
  :global(body) {
    display: grid;
    place-items: center;
    margin: 0 auto;
    width: 100%;
    max-width: 1024px;
    height: 100svh;
    overflow: hidden;
  }

  .container {
    display: flex;
    flex-direction: column;
    width: min(95%, 960px);
    margin: 2rem;
    background-color: #eee;
    border-radius: 1rem;
    max-height: calc(100vh - 4rem);
  }

  nav {
    display: flex;
    justify-content: flex-start;
    align-items: center;
    gap: 1rem;
    padding-block: 1rem;
    padding-inline: 2rem;
    border-radius: 1rem 1rem 0 0;
    background-color: #333;

    h1 {
      color: white;
      font-size: 2.5rem;
      font-family:
        "Operator Mono", "Cascadia Code", "Source Code Pro", Menlo, Consolas, "DejaVu Sans Mono",
        monospace;
      font-weight: 500;
      text-wrap: balance;
    }
  }

  .content {
    display: flex;
    flex-direction: column;
    padding: 2rem;
    overflow-y: scroll;

    p {
      font-size: 1.25rem;
      margin-bottom: 1rem;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .warning-text {
      color: crimson;
    }
  }

  @media (max-width: 768px) {
    nav {
      h1 {
        font-size: 2rem;
      }
    }
    .content p {
      flex-direction: column;
      align-items: flex-start;
      justify-content: start;
    }
  }

  @media (max-width: 500px) {
    nav h1 {
      font-size: 1.5rem;
    }
    .content p {
      font-size: 1rem;
    }
  }
</style>
