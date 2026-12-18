<script lang="ts">
  import type { PageProps } from "./$types"
  import logo from "../assets/SvelteLogo.svg"
  import { examples, type Example } from "./lib/demo"
  import DemoList from "./lib/DemoList.svelte"

  const { data }: PageProps = $props()
  let selected = $state.raw<Example>(examples[0])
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

  <div class="examples" role="group" aria-label="Examples">
    {#each examples as example (example.name)}
      <button
        type="button"
        aria-pressed={selected === example}
        onclick={() => (selected = example)}
      >
        {example.name}
      </button>
    {/each}
  </div>

  {#key selected}
    <DemoList example={selected} {data} />
  {/key}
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
  h1,
  a {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  header {
    justify-content: space-between;
    padding-inline: var(--gutter);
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
    cursor: pointer;
  }

  :focus-visible {
    outline: 2px solid var(--orange);
    outline-offset: 3px;
  }

  .examples {
    display: flex;
    padding-inline: var(--gutter);
    gap: 1.75rem;
    border-bottom: 1px solid #e8e7ea;
  }

  button {
    background: transparent;
    border: 0;
    border-bottom: 3px solid transparent;
    padding: 0.75rem 0.125rem 0.5625rem;
    color: #625e68;
    font-weight: 600;
    cursor: pointer;
  }

  button:hover,
  button[aria-pressed="true"] {
    color: #b22f00;
  }

  button[aria-pressed="true"] {
    border-color: var(--orange);
  }

  button:focus-visible {
    outline-offset: -2px;
  }

  @media (max-width: 46rem), (max-height: 32rem) {
    main {
      width: 100%;
      height: 100dvh;
      margin: 0;
      border-radius: 0;
      box-shadow: none;
    }

    header {
      padding-block: 0.75rem;
    }
  }

  @media (max-width: 35rem) {
    .examples {
      justify-content: space-between;
      gap: 0.5rem;
    }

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
