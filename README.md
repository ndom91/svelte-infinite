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

✨ Flexible  
⏰ Infinite Loop Detection  
📣 Control Loader State  
🔎 `IntersectionObserver` based  
🔥 Using Runes and Snippets  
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

Create one `LoaderState` per list. In this example, `/api/users` returns an array and an empty array signals the end of the list.

```svelte
<script lang="ts">
  import { InfiniteLoader, LoaderState } from "svelte-infinite"

  type User = { id: number; name: string }
  const loaderState = new LoaderState()
  const users = $state<User[]>([])

  async function loadMore() {
    const response = await fetch(`/api/users?skip=${users.length}`)
    if (!response.ok) return loaderState.error()

    const page: User[] = await response.json()
    if (!page.length) return loaderState.complete()

    users.push(...page)
    loaderState.loaded()
  }
</script>

<InfiniteLoader {loaderState} triggerLoad={loadMore}>
  {#each users as user (user.id)}
    <div>{user.name}</div>
  {/each}
</InfiniteLoader>
```

## 🍍 SvelteKit example

The [demo](https://github.com/ndom91/svelte-infinite/tree/main/src/routes) renders the first page on the server. Both `+page.server.ts` and `/api/data` return `{ items, totalCount }`. Using the number of displayed items as the offset lets a failed request retry the same page.

```svelte
<script lang="ts">
  import { resolve } from "$app/paths"
  import { InfiniteLoader, LoaderState } from "svelte-infinite"
  import type { PageData, PageProps } from "./$types"

  const { data }: PageProps = $props()
  let allItems = $derived(data.items)
  const loaderState = $derived.by(() => {
    const state = new LoaderState()
    if (data.items.length) state.loaded()
    if (data.items.length >= data.totalCount) state.complete()
    return state
  })

  async function loadMore() {
    const state = loaderState
    const response = await fetch(`${resolve("/api/data")}?skip=${allItems.length}`)
    if (!response.ok) return state.error()

    const { items, totalCount }: PageData = await response.json()
    if (state !== loaderState) return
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

`InfiniteLoader` observes a target after the list. When it enters the configured margin, the loader calls `triggerLoad`. After each successful load it checks the target again, so a short page can fill the viewport without another scroll. Call `complete()` when there is nothing left to fetch.

A rejected promise or a call to `error()` pauses automatic loading until the user retries or you reset the controller.

### `loaderState` Controller

The `loaderState` controller has 4 methods on it. You should call these at the appropriate times to control the internal state of the `InfiniteLoader`.

- `loaderState.loaded()`
  - Designed to be called after a successful fetch. Will set the internal state back to `READY` so another fetch can be attempted.
- `loaderState.error()`
  - Designed to be called after a failed fetch or any other error. This will cause the `InfiniteLoader` to render a "Retry" button by default, or the `error` snippet.
- `loaderState.complete()`
  - Designed to be called when you've reached the end of your list and there are no more items to fetch. This will render "No results" (or `noResults`) if no page has loaded yet; otherwise it renders "No more data" (or `noData`).
- `loaderState.reset()`
  - Designed to be called when you want to reset the state of the `InfiniteLoader` to its initial state, for example if there is a search input tied to your data and the user enters a new query.

### `InfiniteLoader` Props

- `loaderState: LoaderState` - **required**
  - A separate instance of the `LoaderState` class for each list.
- `triggerLoad: () => Promise<void>` - **required**
  - The async function to call when we should attempt to load more data to show.
- `intersectionOptions: `[`IntersectionObserverInit`](https://developer.mozilla.org/en-US/docs/Web/API/IntersectionObserver/IntersectionObserver#options)` = { rootMargin: "0px 0px 200px 0px" }` - optional
  - The options to pass to the `IntersectionObserver` instance. See [MDN](https://developer.mozilla.org/en-US/docs/Web/API/IntersectionObserver/IntersectionObserver#options) for more details. The default `rootMargin` value will cause the target to intersect 200px earlier and trigger the `loadMore` function before it actually intersects with the root element (window by default). This has the effect of beginning to load the next page of data before the user has actually reached the current bottom of the list, making the experience feel more smooth.
  - If you are using a separate scroll container (element with `overflow-y: scroll`) other than the window / viewport, then it might be necessary for you to also pass a [custom `root` element](https://developer.mozilla.org/en-US/docs/Web/API/IntersectionObserver/root) here.
- `loopTimeout: number = 3000` - optional
  - Length of the cool down period (in milliseconds).
- `loopDetectionTimeout: number = 2000` - optional
  - The time in milliseconds in which the `loopMaxCalls` count must be hit in order to trigger a cool down period.
- `loopMaxCalls: number = 5` - optional
  - The number of successful loads within the rolling `loopDetectionTimeout` window that triggers a pause. The loader checks the target again after `loopTimeout`.
- `unstyled: boolean = false` - optional
  - Disables the built-in styles for this loader while keeping its class names, snippets, and scroll behavior. You can style the target with `.infinite-intersection-target` in your own CSS.
- `class: string` - optional
  - Adds classes to the outer `.infinite-loader-wrapper` in either mode, for example `<InfiniteLoader {loaderState} triggerLoad={loadMore} class="feed" unstyled>…</InfiniteLoader>`.

### `InfiniteLoader` Snippets

Snippets [replace slots](https://svelte.dev/docs/svelte/snippet#Snippets-and-slots) in Svelte 5, and as such are used here to customize the content shown at the bottom of the scroller in various states. The `InfiniteLoader` component has 5 snippet "slots" available.

- `loading`
  - Shown while calling `triggerLoad` and waiting on a response.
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

[Publish to npm](.github/workflows/publish.yml) runs on new stable tags such as `v1.2.3`. It checks that the commit is on `main` and that the tag matches the package version. After lint, type checks, tests, and a production build, a separate job publishes the verified tarball with [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) and provenance. Prerelease tags and updates to existing tags do not publish.

**One-time setup** — restrict the GitHub `npm` environment to deployment tags matching `v*.*.*`. Limit who can create release tags with a repository ruleset. As an authenticated npm maintainer, authorize the workflow using a recent npm CLI with `npm trust` support.

```bash
npm trust github svelte-infinite --repo ndom91/svelte-infinite --file publish.yml --env npm --allow-publish
```

No npm token is needed in GitHub. To release from a clean, up-to-date `main`, choose an unused version and push the version commit before the tag.

```bash
version=0.7.2 # Example only. Set this to the next release version.
npm version "$version"
git push origin main
git push origin "refs/tags/v$version"
```

If a tag already exists, choose a new unused version. Never move a published tag.

## 📝 License

MIT
