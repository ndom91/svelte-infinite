<p align="center">
  <img src="https://raw.githubusercontent.com/ndom91/svelte-infinite/main/src/assets/SvelteLogo.svg" width="60" height="72" alt="Svelte" />
</p>

<h1 align="center">Svelte Infinite</h1>

<p align="center">
  Infinite scrolling for Svelte 5. Load a feed, scroll back through chat history, or page through a row of cards.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/svelte-infinite"><img src="https://img.shields.io/npm/v/svelte-infinite?style=for-the-badge&amp;labelColor=000000&amp;color=ff3e00&amp;label=npm" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/svelte-infinite"><img src="https://img.shields.io/npm/dm/svelte-infinite?style=for-the-badge&amp;labelColor=000000&amp;color=ff3e00" alt="Monthly npm downloads" /></a>
  <a href="https://svelte.dev"><img src="https://img.shields.io/badge/Svelte-5.29%2B-ff3e00?style=for-the-badge&amp;labelColor=000000&amp;logo=svelte&amp;logoColor=ff3e00" alt="Svelte 5.29 or newer in the 5.x series" /></a>
  <a href="https://github.com/ndom91/svelte-infinite/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-ff3e00?style=for-the-badge&amp;labelColor=000000" alt="MIT license" /></a>
</p>

<p align="center">
  <a href="https://svelte-5-infinite.vercel.app"><strong>Live demo</strong></a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#examples">Examples</a> ·
  <a href="#api">API</a> ·
  <a href="https://github.com/ndom91/svelte-infinite/blob/main/docs/migration_v1.0.1.md">Migrating to v1</a> ·
  <a href="#contributing">Contributing</a>
</p>

## Quick start

```sh
pnpm add svelte-infinite
```

Svelte Infinite requires Svelte 5.29 or later in the 5.x series. It works with or without SvelteKit and adds no runtime dependencies.

Wrap your list in `InfiniteLoader` and give it a function that fetches one page. Here, `/api/users?skip=20` returns the users after the first 20. An empty array signals the end of the list.

```svelte
<script lang="ts">
  import { InfiniteLoader, LoadResult, type LoadHandler } from "svelte-infinite"

  type User = { id: number; name: string }
  const users = $state<User[]>([])

  const loadMore: LoadHandler = async (_state, signal) => {
    const response = await fetch(`/api/users?skip=${users.length}`, { signal })
    if (!response.ok) throw new Error("Could not load users")

    const page: User[] = await response.json()
    if (signal.aborted) return
    if (!page.length) return LoadResult.empty

    users.push(...page)
  }
</script>

<InfiniteLoader triggerLoad={loadMore}>
  {#each users as user (user.id)}
    <div>{user.name}</div>
  {/each}
</InfiniteLoader>
```

Each loader creates its own controller and passes it to `loadMore` with a fresh abort signal. Pass your own [LoaderState](#loaderstate) if you need to reset the list from outside the callback.

The loader starts fetching **200px before the end** of the list. After each successful request, it checks again so short pages can fill the viewport. If a request fails, the built-in **Retry** button tries the same offset because `users.length` hasn't changed.

## Examples

Try the [live demo](https://svelte-5-infinite.vercel.app). Scroll down in **Feed**, scroll up in **Chat**, move sideways in **Cards**, or use the **Load more** button in **Manual**. Each example starts with the same 20 rows from the server. Switching examples cancels any pending request and restores that first page. If a request fails, select **Try again** to retry the same page.

[Chat history](#chat-history) · [Horizontal cards](#horizontal-cards) · [Load more button](#load-more-button) · [Standalone loader](#standalone-loader) · [Search and filters](#search-and-filters) · [SvelteKit and SSR](#sveltekit-and-ssr)

### Chat history

Use `direction="top"` and prepend older messages with `unshift`. A keyed `{#each}` lets the loader keep the same message in view, even when new messages arrive at the bottom during the request.

```svelte
<script lang="ts">
  import { InfiniteLoader, type LoadHandler } from "svelte-infinite"

  const messages = $state<{ id: number; body: string }[]>([])

  const loadOlder: LoadHandler = async (state, signal) => {
    const before = messages[0]?.id ?? ""
    const response = await fetch(`/api/messages?before=${before}`, { signal })
    if (!response.ok) throw new Error("Could not load messages")

    const older: typeof messages = await response.json()
    if (signal.aborted) return
    if (!older.length) return state.complete()

    messages.unshift(...older)
  }
</script>

<div style="max-height: 60vh; overflow-y: auto">
  <InfiniteLoader direction="top" triggerLoad={loadOlder}>
    {#each messages as message (message.id)}
      <p>{message.body}</p>
    {/each}
  </InfiniteLoader>
</div>
```

The first request asks for the most recent page. Each page should arrive in chronological order.

### Horizontal cards

Reuse the [quick start](#quick-start) script and replace the markup. With `direction="right"`, the wrapper arranges cards in a row. `distance={500}` starts loading 500px before the right edge. To prepend cards, use `direction="left"` and insert them at the start of the array.

```svelte
<div style="overflow-x: auto">
  <InfiniteLoader direction="right" distance={500} triggerLoad={loadMore}>
    {#each users as user (user.id)}
      <article style="width: 14rem">{user.name}</article>
    {/each}
  </InfiniteLoader>
</div>
```

### Load more button

Add `manual` to request one page per click, including the first. Omit the `loadButton` snippet to use the built-in button.

```svelte
<InfiniteLoader manual triggerLoad={loadMore}>
  {#each users as user (user.id)}
    <div>{user.name}</div>
  {/each}
  {#snippet loadButton(load, disabled)}
    <button type="button" {disabled} onclick={load}>Show more users</button>
  {/snippet}
</InfiniteLoader>
```

### Standalone loader

Keep your own list markup by placing the loader next to it. Without `children`, the component renders only the observed target and its status UI. Place it at the edge where you want to load more.

```svelte
<ul>
  {#each users as user (user.id)}
    <li>{user.name}</li>
  {/each}
</ul>
<InfiniteLoader triggerLoad={loadMore} class="feed" />
```

### Search and filters

Pass the search term or a stable filter ID as `resetKey`. When it changes, the loader cancels the previous request, resets its controller and rechecks the target. Your component clears the results and any pagination cursor.

<details>
<summary>Show a searchable list with request cancellation</summary>

```svelte
<script lang="ts">
  import { InfiniteLoader, type LoadHandler } from "svelte-infinite"

  let query = $state("")
  let results = $state<{ id: number; title: string }[]>([])

  const search: LoadHandler = async (state, signal) => {
    const params = new URLSearchParams({ query, skip: String(results.length) })
    const response = await fetch(`/api/search?${params}`, { signal })
    if (!response.ok) throw new Error("Search failed")

    const page: typeof results = await response.json()
    if (signal.aborted) return
    if (!page.length) return state.complete()

    results.push(...page)
  }
</script>

<label>
  Search
  <input
    type="search"
    value={query}
    oninput={(event) => {
      query = event.currentTarget.value
      results = []
    }}
  />
</label>

<InfiniteLoader resetKey={query} triggerLoad={search}>
  {#each results as result (result.id)}
    <p>{result.title}</p>
  {/each}
</InfiniteLoader>
```

</details>

### SvelteKit and SSR

If the server rendered the first page, pass `initiallyLoaded={items.length > 0}`. An empty next page then shows “No more data” when rows are already visible. If the server also knows the list is complete, call `complete()` on an explicit controller before rendering to avoid an extra request.

<details>
<summary>Show the SvelteKit page with a server-rendered first page</summary>

The [demo server](https://github.com/ndom91/svelte-infinite/blob/main/src/routes/+page.server.ts) and its [pagination endpoint](https://github.com/ndom91/svelte-infinite/blob/main/src/routes/api/data/+server.ts) both return `{ items, totalCount }`. Like the [demo list](https://github.com/ndom91/svelte-infinite/blob/main/src/routes/lib/DemoList.svelte), this example creates a new controller when navigation replaces the server data.

```svelte
<script lang="ts">
  import { resolve } from "$app/paths"
  import { InfiniteLoader, LoaderState, LoadResult, type LoadHandler } from "svelte-infinite"
  import type { PageData, PageProps } from "./$types"

  const { data }: PageProps = $props()
  let items = $derived(data.items)
  const loaderState = $derived.by(() => {
    const state = new LoaderState({ initiallyLoaded: data.items.length > 0 })
    if (data.items.length >= data.totalCount) state.complete()
    return state
  })

  const loadMore: LoadHandler = async (_state, signal) => {
    const response = await fetch(`${resolve("/api/data")}?skip=${items.length}`, { signal })
    if (!response.ok) throw new Error("Could not load the next page")

    const page: PageData = await response.json()
    if (signal.aborted) return
    if (!page.items.length) return LoadResult.empty
    items = [...items, ...page.items]
    return items.length >= page.totalCount ? LoadResult.lastPage : LoadResult.loaded
  }
</script>

<InfiniteLoader {loaderState} triggerLoad={loadMore}>
  {#each items as item (item.id)}
    <p>{item.body}</p>
  {/each}
</InfiniteLoader>
```

</details>

## API

### InfiniteLoader

`triggerLoad` is the only required prop. Load from an array or cache synchronously, or return a promise for an asynchronous request. Your callback can take both arguments, just the controller, or no arguments.

### Load results

Return a `LoadResult` from `triggerLoad` or call a method on the controller. A controller update takes precedence over a returned result.

| Page                             | Return value                   | Controller method                  | What happens                                                                                                                 |
| -------------------------------- | ------------------------------ | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| More items may be available      | `LoadResult.loaded` or nothing | `state.loaded()`                   | The loader is ready for another page.                                                                                        |
| No new items                     | `LoadResult.empty`             | `state.complete()`                 | Loading stops. The loader shows “No results” for an empty list or “No more data” if a previous page was loaded or preloaded. |
| The page contains the last items | `LoadResult.lastPage`          | `state.loaded({ complete: true })` | Loading stops and shows “No more data”, even on the first page.                                                              |

For example, a synchronous handler can reveal cached items in batches without an extra request at the end.

```ts
import { LoadResult } from "svelte-infinite"

function loadMore() {
  const page = cachedUsers.slice(users.length, users.length + 20)
  if (!page.length) return LoadResult.empty
  users.push(...page)
  return users.length === cachedUsers.length ? LoadResult.lastPage : LoadResult.loaded
}
```

### Errors and cancellation

- **Failure** — throw or call `state.error(cause)` to pause loading until retry or reset. `state.cause` holds the original value until retry, reset or another status change. The default UI keeps the details private. The loader does not log failures or rethrow them from `load()` or `retry()`.
- **Cancellation** — pass `signal` to `fetch`. Resetting, replacing the controller or unmounting aborts the signal. The loader ignores returned results and errors from canceled requests. Check `signal.aborted` before updating items or calling controller methods after an `await`, including in a `catch` block. Requests share the same controller, so a late `state.error()` can affect a newer load.

To log failures in your app, check for cancellation before reporting the error.

```ts
try {
  const page = await fetchPage(signal)
  if (signal.aborted) return
  if (!page.length) return state.complete()
  users.push(...page)
} catch (cause) {
  if (signal.aborted) return
  console.error("Could not load users", cause)
  state.error(cause)
}
```

### TypeScript

A `LoadHandler` returns `void | LoadResult | Promise<void | LoadResult>`. The snippet actions `load()` and `retry()` return `Promise<void>`.

Import `LoadHandler` to infer the controller and signal in a callback. For wrappers and shared settings, use `InfiniteLoaderProps`, `LoadDirection` and `LoadStatus` from the package root.

```ts
import type { InfiniteLoaderProps, LoadDirection, LoadStatus } from "svelte-infinite"

const direction: LoadDirection = "top"
const options = {
  direction,
  loopProtection: { maxCalls: 3 }
} satisfies Partial<InfiniteLoaderProps>
const labels: Partial<Record<LoadStatus, string>> = { LOADING: "Fetching messages" }
```

### Props

| Prop                  | Default                       | Behavior                                                                                                                                        |
| --------------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `triggerLoad`         | Required                      | Fetch one page. Only one request runs at a time for the current controller version.                                                             |
| `direction`           | `"bottom"`                    | Append at `"bottom"` or `"right"`. Prepend at `"top"` or `"left"`.                                                                              |
| `distance`            | `200`                         | Start loading this many pixels before the active edge. Use `0` to wait for intersection.                                                        |
| `loaderState`         | Private instance              | Pass a [LoaderState](#loaderstate) to control the list from outside the callback.                                                               |
| `initiallyLoaded`     | `false`                       | Mark the private controller as having existing results on mount.                                                                                |
| `resetKey`            | `undefined`                   | Reset a reused controller when the key changes (`Object.is`). A replacement controller keeps its own state.                                     |
| `disabled`            | `false`                       | Pause observation and block clicks and retries. A pending request can finish.                                                                   |
| `manual`              | `false`                       | Show a button, clear any cooldown and skip observation and automatic loop detection.                                                            |
| `intersectionOptions` | [Auto](#scroll-containers)    | Override any [IntersectionObserver option](https://developer.mozilla.org/en-US/docs/Web/API/IntersectionObserver/IntersectionObserver#options). |
| `class`               | None                          | Add classes to the wrapper, or to the target in standalone mode.                                                                                |
| `loopProtection`      | [Enabled](#loop-protection)   | Set the automatic load limit, time window and cooldown, or pass `false` to disable protection.                                                  |
| `messages`            | [English defaults](#messages) | Override individual labels for the built-in UI.                                                                                                 |
| `unstyled`            | `false`                       | Disable built-in styles and the spinner. Retain class names, snippets and behavior.                                                             |

### Scroll containers

The loader looks for the nearest ancestor with `overflow: auto` or `scroll` on the loading axis. A list with `max-height` and `overflow-y: auto` works even before it fills the container. If no ancestor qualifies, the loader uses the viewport.

A wrapper that only clips content sideways with `overflow-x: hidden` can also appear vertically scrollable to the browser. The loader skips it when the computed `overflow-y` is `auto`, the wrapper has no vertical scroll range and `max-height` is `none`. For horizontal lists, the same rule applies with the axes reversed. Set `intersectionOptions.root` to choose a specific container.

`distance` extends only the loading edge, in pixels. Negative or non-finite values fall back to 200. An explicit `intersectionOptions.rootMargin` overrides `distance`.

| To do this                          | Pass this prop                              |
| ----------------------------------- | ------------------------------------------- |
| Observe a specific container        | `intersectionOptions={{ root: container }}` |
| Force the viewport                  | `intersectionOptions={{ root: null }}`      |
| Wait until the target is visible    | `distance={0}`                              |
| Fetch 500px before the loading edge | `distance={500}`                            |

For top and left loads, keep row keys stable. The loader tracks a visible item and corrects any movement left after native scroll anchoring. It makes the correction immediately, even with `scroll-behavior: smooth`. If a child element disappears, the loader can use the surviving row. If no anchor survives, it preserves the offset from the bottom or right edge, including in right-to-left layouts.

### Loop protection

By default, five successful loads within two seconds trigger a three-second pause. Only loads in automatic mode that leave the controller ready count, including calls to `loaderState.load()`. After the pause, the loader checks the target again. This protects against an endpoint that keeps returning empty pages without signaling the end of the list.

Set any subset of the following options with `loopProtection={{ maxCalls: 3, windowMs: 2000, cooldownMs: 5000 }}`. Use the exported `LoopProtectionOptions` type for shared settings.

| Option       | Default | Purpose                                    |
| ------------ | ------: | ------------------------------------------ |
| `maxCalls`   |     `5` | Successful loads needed to trigger a pause |
| `windowMs`   |  `2000` | Rolling time window in milliseconds        |
| `cooldownMs` |  `3000` | Pause duration in milliseconds             |

Use a positive safe integer for `maxCalls`, a positive finite number for `windowMs` and a delay between 1 and 2,147,483,647 ms for `cooldownMs`. Each invalid or omitted field uses its own default. Changes apply to the next successful load and leave an active cooldown intact.

`loopProtection={false}` clears the cooldown and history but keeps automatic loading active. Only disable protection if your handler reliably signals the end of the list. A visible target can otherwise trigger requests indefinitely. Manual mode always skips loop protection.

### LoaderState

For external control, import `LoaderState` from `svelte-infinite`, create one `const loaderState = new LoaderState()` per list and pass it to `<InfiniteLoader {loaderState} triggerLoad={loadMore}>`. For preloaded rows, use `new LoaderState({ initiallyLoaded: true })`. An explicit controller supplies its own initial state.

| Method          | Effect                                                                                                            |
| --------------- | ----------------------------------------------------------------------------------------------------------------- |
| `load()`        | Load one page when ready in either mode, even if the target is off screen.                                        |
| `retry()`       | Retry a failed load. Ignored unless the controller is in `ERROR`.                                                 |
| `loaded()`      | Mark a page as successful and return to `READY`. Pass `loaded({ complete: true })` to mark a nonempty final page. |
| `complete()`    | Stop fetching. Show `noResults` before the first successful page or `noData` after it.                            |
| `error(cause?)` | Enter `ERROR` and offer a retry. The optional cause can be any value.                                             |
| `reset()`       | Cancel pending work, clear the cooldown and load history, and start a fresh list.                                 |

Both `load()` and `retry()` return `Promise<void>`. They share the built-in controls’ request checks and error handling. Calls are ignored before mount, after unmount, while disabled, while a request is pending or after completion. In automatic mode, `load()` also respects loop protection. When replacing a controller, wait for Svelte’s `tick()` before calling the new one.

Read the current state from the read-only `status` property or use the reactive getters `isReady`, `isLoading`, `isComplete` and `isError`. They reflect the matching status. `isPending` stays true until the request finishes or is canceled, even if the handler calls `loaded()` or `error()` early. `isCoolingOff` tracks automatic loop protection pauses.

For controls outside the loader, use `canLoad` and `canRetry`. Both are reactive and start out false during server rendering. This example uses the [quick start](#quick-start) script with an imported `LoaderState` and `const loaderState = new LoaderState()`.

```svelte
<button type="button" disabled={!loaderState.canLoad} onclick={loaderState.load}>
  Load next page
</button>
<InfiniteLoader {loaderState} triggerLoad={loadMore} manual>
  {#each users as user (user.id)}
    <div>{user.name}</div>
  {/each}
  {#snippet loadButton()}{/snippet}
</InfiniteLoader>
```

`hasResults` is the inverse of the read-only `isFirstLoad` property. It tracks successful or preloaded pages even after an error or completion. It does not inspect your array. Calling `reset()` immediately aborts the pending request’s signal and increments the read-only `resetVersion`.

### Messages

Pass a partial `LoaderMessages` object to translate or change the built-in text. The labels update when the prop changes. A custom snippet replaces its corresponding UI, including its labels. The loader trims whitespace and uses the defaults for missing or blank labels.

```svelte
<InfiniteLoader
  triggerLoad={loadMore}
  messages={{ loading: "Fetching users…", noResults: "No users found", retry: "Try again" }}
>
  {#each users as user (user.id)}
    <div>{user.name}</div>
  {/each}
</InfiniteLoader>
```

| Key          | Default text                          |
| ------------ | ------------------------------------- |
| `loading`    | Loading...                            |
| `noResults`  | No results                            |
| `noData`     | No more data                          |
| `coolingOff` | Potential loop detected, please wait. |
| `error`      | Oops, something went wrong            |
| `retry`      | Retry                                 |
| `loadMore`   | Load more                             |

### Snippets and styling

Use [Svelte snippets](https://svelte.dev/docs/svelte/snippet) to customize the controls and messages at the loading edge. The example below reuses the [quick start](#quick-start) script. You can omit trailing snippet arguments that you don’t use.

If you replace `loaderState`, saved `load` and `retry` callbacks from the previous controller do nothing. Use the callbacks supplied to the current snippets.

| Snippet                         | When it appears                                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `children()`                    | Your list items. Omit for a standalone loader.                                                          |
| `loading()`                     | While a request is loading. Replaces the spinner and text.                                              |
| `loadButton(load, disabled)`    | When ready in manual mode. Forward both arguments to your button.                                       |
| `error(retry, disabled, cause)` | After a failure. Forward `disabled` to the retry button. Narrow `cause` from `unknown` before using it. |
| `noResults()`                   | The list completed without any results.                                                                 |
| `noData()`                      | The list reached the end after displaying results.                                                      |
| `coolingOff()`                  | During a pause triggered by loop protection.                                                            |

```svelte
<InfiniteLoader triggerLoad={loadMore}>
  {#each users as user (user.id)}
    <div>{user.name}</div>
  {/each}
  {#snippet loading()}
    <label>
      Loading users
      <progress></progress>
    </label>
  {/snippet}
  {#snippet error(retry, disabled, cause)}
    <p role="alert">
      {cause instanceof TypeError ? "Check your connection" : "Could not load users"}
    </p>
    <button type="button" {disabled} onclick={retry}>Try again</button>
  {/snippet}
</InfiniteLoader>
```

The default spinner inherits the text color and respects reduced motion. With `unstyled`, style `.infinite-loader-wrapper` and `.infinite-intersection-target` yourself. For horizontal lists, provide a row layout and give the target a measurable width.

## Contributing

Use Node.js 24.15+ within 24.x or Node.js 26+ and the pnpm version pinned in [package.json](https://github.com/ndom91/svelte-infinite/blob/main/package.json).

```sh
pnpm install --frozen-lockfile
pnpm dev
```

The [demo](https://github.com/ndom91/svelte-infinite/tree/main/src/routes) delays each API request by one second. Each request, including retries, has a 5% chance of a simulated failure.

[CI](https://github.com/ndom91/svelte-infinite/actions/workflows/ci.yml) runs on pull requests and pushes to `main`. Run the same checks locally before opening a pull request.

```sh
pnpm lint
pnpm check
pnpm test run
pnpm build
pnpm size
pnpm exec playwright install chromium --only-shell
pnpm test:browser
pnpm test:compat
```

The browser tests start the built demo on port 4173 and use controlled responses for scrolling, retries and cancellation. They also test the packaged scroll helper in nested, smooth-scrolling and right-to-left layouts. Install Chromium once, then rerun `pnpm build` and `pnpm test:browser` after edits. On Linux, add `--with-deps` to the browser install command if system dependencies are missing.

After building, `pnpm size` measures the minified client bundle with built-in CSS and excludes the Svelte runtime. CI reports the result in the job summary and fails above 4.5 KiB gzipped.

The compatibility check installs the packed library in temporary npm projects with Svelte 5.29.0 and the latest Svelte 5 allowed by npm. It checks TypeScript declarations, server rendering, hydration, automatic loading and retries without SvelteKit. CI tests the exact tarball prepared for publication. Local npm release-age settings can select a slightly older version.

[Report a bug](https://github.com/ndom91/svelte-infinite/issues/new) · [Browse issues](https://github.com/ndom91/svelte-infinite/issues)

## License

[MIT](https://github.com/ndom91/svelte-infinite/blob/main/LICENSE) © Nico Domino
