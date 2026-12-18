<p align="center">
 <img align="center" src="https://raw.githubusercontent.com/ndom91/svelte-infinite/51683d459ae954a99e7c5c25817ed667678a0840/src/assets/SvelteLogo.svg" height="96" />
 <h1 align="center">
  Svelte Infinite
 </h1>
</p>

![](https://img.shields.io/badge/typescript-black?style=for-the-badge&logo=typescript&logoColor=white)
![](https://img.shields.io/badge/only-svelte5?style=for-the-badge&logo=svelte&logoColor=white&label=svelte5&labelColor=black&color=black)
[![](https://img.shields.io/npm/v/svelte-infinite?style=for-the-badge&labelColor=black&color=black)](https://npmjs.org/packages/svelte-infinite)
[![](https://img.shields.io/npm/dm/svelte-infinite?style=for-the-badge&labelColor=black&color=black)](https://npmjs.org/packages/svelte-infinite)
[![](https://img.shields.io/badge/demo-black?style=for-the-badge&logo=&logoColor=white&labelColor=black&color=black)](https://svelte-5-infinite.vercel.app)

↔️ Load more items at any edge of a vertical or horizontal list<br>
🔎 Fill short pages automatically with `IntersectionObserver`<br>
🔄 Reset on filter changes with `resetKey`<br>
⏰ Pause rapid requests with configurable loop detection<br>
🔥 Use Svelte 5 snippets with a wrapped list or a standalone loader<br>
🧑‍🔧 **Demo**: [svelte-5-infinite.vercel.app](https://svelte-5-infinite.vercel.app)

> [!WARNING]
> `v0.5.0` contains a breaking change. See [this PR](https://github.com/ndom91/svelte-infinite/pull/12) for more details including migration steps.

## 🏗️ Getting Started

The library requires Svelte 5.29 or newer in the Svelte 5 series for [attachments](https://svelte.dev/docs/svelte/@attach). SvelteKit is optional.

```bash
npm install svelte-infinite
# or
pnpm add svelte-infinite
# or
yarn add svelte-infinite
```

Each loader creates its own controller and passes it to `triggerLoad`. In this example, `/api/users` returns an array and an empty array signals the end of the list.

```svelte
<script lang="ts">
  import { InfiniteLoader, type LoaderState } from "svelte-infinite"

  type User = { id: number; name: string }
  const users = $state<User[]>([])

  async function loadMore(loaderState: LoaderState, signal: AbortSignal) {
    const response = await fetch(`/api/users?skip=${users.length}`, { signal })
    if (signal.aborted) return
    if (!response.ok) return loaderState.error()

    const page: User[] = await response.json()
    if (signal.aborted) return
    if (!page.length) return loaderState.complete()

    users.push(...page)
  }
</script>

<InfiniteLoader triggerLoad={loadMore}>
  {#each users as user (user.id)}
    <div>{user.name}</div>
  {/each}
</InfiniteLoader>
```

## 🍍 SvelteKit example

Set `initiallyLoaded={items.length > 0}` when the list already contains rows on mount. An empty next page then shows “No more data” instead of “No results”. This flag doesn't stop fetching. If you already know the list is complete, supply a controller and call `complete()` before rendering.

The [demo](https://github.com/ndom91/svelte-infinite/tree/main/src/routes) renders the first page on the server. Both `+page.server.ts` and `/api/data` return `{ items, totalCount }`. Using the number of displayed items as the offset lets a failed request retry the same page.

```svelte
<script lang="ts">
  import { resolve } from "$app/paths"
  import { InfiniteLoader, LoaderState } from "svelte-infinite"
  import type { PageData, PageProps } from "./$types"

  const { data }: PageProps = $props()
  let allItems = $derived(data.items)
  const loaderState = $derived.by(() => {
    const state = new LoaderState({ initiallyLoaded: data.items.length > 0 })
    if (data.items.length >= data.totalCount) state.complete()
    return state
  })

  async function loadMore(state: LoaderState, signal: AbortSignal) {
    const response = await fetch(`${resolve("/api/data")}?skip=${allItems.length}`, { signal })
    if (signal.aborted) return
    if (!response.ok) return state.error()

    const { items, totalCount }: PageData = await response.json()
    if (signal.aborted) return
    allItems = [...allItems, ...items]
    if (!items.length || allItems.length >= totalCount) state.complete()
    else state.loaded()
  }
</script>

<InfiniteLoader {loaderState} triggerLoad={loadMore}>
  {#each allItems as item (item.id)}
    <p>{item.body}</p>
  {/each}
  {#snippet loading()}
    Loading...
  {/snippet}
  {#snippet error(retry)}
    <button type="button" onclick={retry}>Retry</button>
  {/snippet}
</InfiniteLoader>
```

## ♾️ Usage

`InfiniteLoader` observes a target after the list by default. When it enters the configured margin, the loader calls `triggerLoad`. After each successful load it checks the target again, so a short page can fill the viewport without another scroll. Call `complete()` when there is nothing left to fetch.

A rejected promise or a call to `error()` pauses automatic loading until the user retries or you reset the controller.

### Scroll containers

The loader finds the closest ancestor with `auto` or `scroll` overflow on the loading axis (`overflow-y` for vertical lists, `overflow-x` for horizontal lists), even before the list is long enough to scroll. Otherwise it uses the viewport. It checks again whenever it starts observing. Set `intersectionOptions={{ root: container }}` to choose a specific ancestor or `intersectionOptions={{ root: null }}` to force the viewport.

### Horizontal scrolling

Use `direction="right"` to append cards or `direction="left"` to prepend them. Left loading preserves the visible card’s position, just like top loading. Give the outer container a constrained width and horizontal overflow. The built-in wrapper arranges its children in a row.

```svelte
<div style="overflow-x: auto">
  <InfiniteLoader direction="right" triggerLoad={loadMore}>
    {#each users as user (user.id)}
      <article style="width: 14rem">{user.name}</article>
    {/each}
  </InfiniteLoader>
</div>
```

In standalone mode, position the target yourself at the chosen edge. With `unstyled`, provide the horizontal layout and target dimensions in your own CSS.

### Manual loading

Pass `manual` to show a “Load more” button. Each click requests one page, including the first. The same controller, retry and completion behavior apply. Manual requests bypass automatic loop detection. Omit the `loadButton` snippet to keep the default button.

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

### Loading indicator

The default indicator pairs the text “Loading...” with a CSS spinner that inherits the text color. It stays still when the user requests reduced motion. Pass `unstyled` for plain text or replace the entire indicator with a `loading` snippet. For example, use the browser’s native progress indicator or a custom label.

```svelte
<InfiniteLoader triggerLoad={loadMore}>
  {#snippet loading()}
    <progress aria-label="Loading users"></progress>
  {/snippet}
</InfiniteLoader>
```

With an explicit controller, use this snippet inside the loader to distinguish the first request from later pages.

```svelte
{#snippet loading()}
  {loaderState.isFirstLoad ? "Finding users…" : "Loading more users…"}
{/snippet}
```

### Loading older items at the top

Use `direction="top"` for a message history. Prepend the older messages before the promise resolves. The loader adjusts the same scroll container it observes.

Use a keyed `{#each}` block with stable IDs. The loader keeps a visible item in place as Svelte inserts older rows, even if new messages arrive below it during the request. If no visible element survives the update, the loader falls back to the change in scroll height.

This example expects each page in chronological order, starting with the most recent page. An empty page ends the history.

```svelte
<script lang="ts">
  import { InfiniteLoader, LoaderState } from "svelte-infinite"

  const loaderState = new LoaderState()
  const messages = $state<{ id: number; body: string }[]>([])

  async function loadOlder() {
    const before = messages[0]?.id ?? ""
    const response = await fetch(`/api/messages?before=${before}`)
    if (!response.ok) return loaderState.error()

    const older: typeof messages = await response.json()
    if (!older.length) return loaderState.complete()
    messages.unshift(...older)
    loaderState.loaded()
  }
</script>

<div style="max-height: 60vh; overflow-y: auto">
  <InfiniteLoader {loaderState} triggerLoad={loadOlder} direction="top">
    {#each messages as message (message.id)}
      <p>{message.body}</p>
    {/each}
  </InfiniteLoader>
</div>
```

### Standalone loader

Omit `children` to render just the target and its status UI. Named snippets such as `loading` and `error` still work. Place the loader after the list for bottom loading or before it with `direction="top"` for top loading. This variation on the getting started example keeps the target outside the `<ul>`.

```svelte
<ul>
  {#each users as user (user.id)}
    <li>{user.name}</li>
  {/each}
</ul>
<InfiniteLoader triggerLoad={loadMore} class="feed" />
```

### Resetting a filtered list

Pass a query, filter or tab ID as `resetKey`. Changing the key resets the controller and rechecks the target. The initial key leaves server-rendered state intact. Clear your own items and pagination when changing filters.

Each request gets a fresh `AbortSignal`. The loader aborts it on reset, controller replacement or unmount and ignores the canceled request’s result or rejection. Pass the signal to `fetch`. If your callback also does work that cannot be canceled, check `signal.aborted` before writing results or calling controller methods. The controller's `resetVersion` also changes synchronously on a manual reset.

```svelte
<script lang="ts">
  import { InfiniteLoader, LoaderState } from "svelte-infinite"

  const loaderState = new LoaderState()
  let query = $state("")
  let results = $state<{ id: number; title: string }[]>([])

  async function loadMore(state: LoaderState, signal: AbortSignal) {
    const params = new URLSearchParams({ query, skip: String(results.length) })
    const response = await fetch(`/api/search?${params}`, { signal })
    if (!response.ok) throw new Error("Search failed")

    const page: typeof results = await response.json()
    if (signal.aborted) return
    if (!page.length) return state.complete()
    results.push(...page)
    state.loaded()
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
<InfiniteLoader {loaderState} triggerLoad={loadMore} resetKey={query}>
  {#each results as result (result.id)}
    <p>{result.title}</p>
  {/each}
</InfiniteLoader>
```

### `loaderState` Controller

The `loaderState` controller has 4 methods on it. You should call these at the appropriate times to control the internal state of the `InfiniteLoader`.

- `loaderState.loaded()`
  - Designed to be called after a successful fetch. Will set the internal state back to `READY` so another fetch can be attempted.
- `loaderState.error()`
  - Designed to be called after a failed fetch or any other error. This will cause the `InfiniteLoader` to render a "Retry" button by default, or the `error` snippet.
- `loaderState.complete()`
  - Designed to be called when you've reached the end of your list and there are no more items to fetch. This will render "No results" (or `noResults`) if no page has loaded yet; otherwise it renders "No more data" (or `noData`).
- `loaderState.reset()`
  - Restores the initial state, clears the cooldown and load history, and rechecks the target. Each reset increments the read-only `loaderState.resetVersion`.

### `InfiniteLoader` Props

- `loaderState: LoaderState` - optional
  - Each loader creates a private controller by default. Pass your own `new LoaderState()` to control a list from outside the callback. Use one controller per list.
- `initiallyLoaded: boolean = false` - optional
  - Seeds the private controller once. For an explicit controller use `new LoaderState({ initiallyLoaded: true })`. A reset always starts a fresh list.
- `triggerLoad: (state: LoaderState, signal: AbortSignal) => Promise<void>` - **required**
  - Receives the active controller and cancellation signal. Resolving the promise marks the page loaded unless you call `complete()` or `error()`. Existing callbacks that take no arguments still work.
- `direction: "top" | "bottom" | "left" | "right" = "bottom"` - optional
  - Places the target before the items for top or left loading and after them for bottom or right loading.
- `disabled: boolean = false` - optional
  - Pauses observation and blocks manual loads and retries. A request already running can finish. Re-enabling rechecks the target in automatic mode if the controller is ready. Use `reset()` to cancel and start a fresh list.
- `manual: boolean = false` - optional
  - Shows a button while ready and skips the intersection observer.
- `resetKey: unknown` - optional
  - Calls `loaderState.reset()` when the key changes according to `Object.is`. Use a stable value such as a search string or tab ID.
- `intersectionOptions` ([`IntersectionObserverInit`](https://developer.mozilla.org/en-US/docs/Web/API/IntersectionObserver/IntersectionObserver#options)) - optional
  - The default `rootMargin` adds 200px at the chosen edge and zero at the other three edges. An explicit margin takes precedence. Set `rootMargin: "0px"` to wait until the target is visible.
  - Omit `root` to detect the nearest scroll container. An explicit element or `null` overrides detection.
- `loopTimeout: number = 3000` - optional
  - Length of the cool down period (in milliseconds).
- `loopDetectionTimeout: number = 2000` - optional
  - The time in milliseconds in which the `loopMaxCalls` count must be hit in order to trigger a cool down period.
- `loopMaxCalls: number = 5` - optional
  - The number of successful loads within the rolling `loopDetectionTimeout` window that triggers a pause. The loader checks the target again after `loopTimeout`.
- `unstyled: boolean = false` - optional
  - Disables the built-in styles for this loader while keeping its class names, snippets, and scroll behavior. You can style the target with `.infinite-intersection-target` in your own CSS.
- `class: string` - optional
  - Adds classes to the outer `.infinite-loader-wrapper` or directly to the `.infinite-intersection-target` in standalone mode. Works with `unstyled`.

### `InfiniteLoader` Snippets

Snippets [replace slots](https://svelte.dev/docs/svelte/snippet#Snippets-and-slots) in Svelte 5. The following snippets customize the content shown at the loading edge of the list.

- `loadButton(load, disabled)`
  - Replaces the button in manual mode. Pass `load` to `onclick` and forward `disabled` to the button.
- `loading`
  - Replaces the built-in spinner and text while waiting for `triggerLoad`.
- `noResults`
  - Shown when you call `complete()` before the first successful load.
- `noData`
  - Shown when you call `complete()` after at least one successful load.
- `coolingOff`
  - Shown when the loader has not completed and a loop has been detected. It disappears when the `loopTimeout` cooling-off period expires.
- `error`
  - Shown when `triggerLoad` rejects or you call `loaderState.error()`. The snippet receives a retry callback you can pass to a button’s `onclick` handler.

## 📦 Contributing

Use Node.js 24.15+ (24.x) or 26+ and the pnpm version pinned in `package.json` for development.

```bash
pnpm install --frozen-lockfile
pnpm check
pnpm lint
pnpm test run
pnpm build
```

`pnpm dev` starts the demo. The demo API delays requests by one second and intentionally fails 10% of them so you can test retries.

- Initially inspired by [jonasgeiler/svelte-infinite-loading](https://github.com/jonasgeiler/svelte-infinite-loading)
- Open to contributions, issues, and feedback 🙏

### Publishing to npm

[Publish to npm and GitHub](.github/workflows/publish.yml) runs on new stable tags such as `v1.2.3`. Prerelease tags and updates to existing tags do not publish.

1. `build` checks that the commit is on `main` and the tag matches the package version. It runs lint, type checks, tests and a production build, then packs the library.
2. `publish` publishes that tarball with [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) and provenance.
3. After npm accepts the package, `release` creates a [GitHub Release](https://github.com/ndom91/svelte-infinite/releases) for the existing tag with generated release notes and a link to the exact npm version.

If only `release` fails, use **Re-run failed jobs** in GitHub Actions to retry without publishing to npm again. The job skips existing stable releases and leaves drafts and prereleases for manual review.

**One-time setup** — restrict the GitHub `npm` environment to deployment tags matching `v*.*.*`. Limit who can create release tags with a repository ruleset. As an authenticated npm maintainer, authorize the workflow using a recent npm CLI with `npm trust` support.

```bash
npm trust github svelte-infinite --repo ndom91/svelte-infinite --file publish.yml --env npm --allow-publish
```

No npm token is needed in GitHub. To release from a clean, up-to-date `main`, choose an unused version and push the version commit before the tag.

```bash
npm version minor # Use patch for a bug-fix release.
version=$(node -p "require('./package.json').version")
git push origin main
git push origin "refs/tags/v$version"
```

If a tag already exists, choose a new unused version. Never move a published tag.

## 📝 License

MIT
