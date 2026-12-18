# Migrating to Svelte Infinite v1.0.1

Upgrade directly from any version between **v0.5.2** and **v1.0.0** with `pnpm add svelte-infinite@^1.0.1`.

**Already on v1.0.0?** No API changes are required. If you added workarounds for scrolling, check these two cases.

- **Nested lists.** A wrapper with `overflow-x: hidden` can make the browser report `overflow-y: auto` even when the wrapper grows with the list. v1.0.1 skips that wrapper if it has no vertical scroll range and no `max-height`. The same rule applies horizontally with the axes reversed. If you want that exact wrapper as the root, pass `intersectionOptions={{ root: container }}`.
- **Prepending rows.** Scroll position is restored immediately even with `scroll-behavior: smooth`. The loader can fall back to a surviving row when a child such as a date header disappears. If no anchor survives in a right-to-left list, it preserves the offset from the right edge. Remove any manual correction that now moves the list twice.

## Upgrading from 0.x

Keep `InfiniteLoader`, `triggerLoad` and your keyed list. Existing zero-argument async callbacks still work. If you pass a controller, create a separate `new LoaderState()` for each list.

**Coming from v0.14.x?** Check the [removed API](#removed-api), [loop limits](#loop-protection) and [error logging](#errors-and-retries). If you last used v0.5.2, also check how your app handles the first page, retries, resets and nested scrolling.

## Upgrade checklist

- Use **Svelte 5.29.0 or later within 5.x**. v1 requires Svelte attachments. SvelteKit remains optional.
- Update any wrapper’s peer dependencies to include v1. A range like `^0.5.2` excludes v1.
- Search component markup, spread props, wrappers, mocks and tests for the names below. Run your type checker after editing.
- Test an empty list, a single nonempty page, a failed request followed by a retry, and a reset during a slow request.

## Removed API

| Search for                          | Use in v1                                  |
| ----------------------------------- | ------------------------------------------ |
| `loopMaxCalls`                      | `loopProtection.maxCalls`                  |
| `loopDetectionTimeout`              | `loopProtection.windowMs`                  |
| `loopTimeout`                       | `loopProtection.cooldownMs`                |
| Assignments to `state.status`       | [Controller methods](#controller-state)    |
| Assignments to `state.isFirstLoad`  | `initiallyLoaded`, `loaded()` or `reset()` |
| `LoadResult.complete` (v0.12–v0.14) | `LoadResult.lastPage`                      |

**Keep `state.complete()` and `state.loaded({ complete: true })`.** Only the return constant changed names. In JavaScript, the removed constant reads as `undefined`, which tells the loader to keep going.

## First and final pages

In v0.5.2, `complete()` marked the list as having results, even on an empty first request. Since v0.6.0 it preserves the existing history. If you copied the v0.5.2 example that calls `complete()` immediately after appending the last rows, a one-page list can now show “No results”.

Choose either the return value or the controller method for each outcome. Explicit controller updates take precedence over returned values.

| What the request added         | Return from `triggerLoad`      | Equivalent controller call         |
| ------------------------------ | ------------------------------ | ---------------------------------- |
| Rows, with more pages possible | `LoadResult.loaded` or nothing | `state.loaded()`                   |
| Rows, including the last one   | `LoadResult.lastPage`          | `state.loaded({ complete: true })` |
| No rows, end of list           | `LoadResult.empty`             | `state.complete()`                 |

An empty first response with no preloaded rows shows `noResults`. A nonempty final page or an empty response after earlier results shows `noData`. The loader tracks successful pages and preloaded rows. It cannot inspect your array.

### Updated v0.5.2 example

This version keeps an explicit controller. The endpoint returns `{ items, totalCount }`. The offset comes from the rows already displayed. A failed request leaves that count unchanged, so a retry fetches the same page.

```svelte
<script lang="ts">
  import { InfiniteLoader, LoaderState, LoadResult, type LoadHandler } from "svelte-infinite"

  type User = { id: number; body: string }
  const users = $state<User[]>([])
  const loaderState = new LoaderState()

  const loadMore: LoadHandler = async (_state, signal) => {
    const response = await fetch(`/api/data?limit=20&skip=${users.length}`, { signal })
    if (!response.ok) throw new Error("Could not load users")

    const page: { items: User[]; totalCount: number } = await response.json()
    if (signal.aborted) return
    if (!page.items.length) return LoadResult.empty

    users.push(...page.items)
    if (users.length >= page.totalCount) return LoadResult.lastPage
  }
</script>

<InfiniteLoader {loaderState} triggerLoad={loadMore}>
  {#each users as user (user.id)}
    <p>{user.body}</p>
  {/each}
  {#snippet error(retry, disabled)}
    <button type="button" {disabled} onclick={retry}>Retry</button>
  {/snippet}
</InfiniteLoader>
```

**Already have rows from SSR or a cache?** Use `new LoaderState({ initiallyLoaded: users.length > 0 })`. If all rows are already present, call `loaderState.complete()` before rendering. If you omit `loaderState`, pass `initiallyLoaded={users.length > 0}` to the component instead. An explicit controller supplies its own initial state. See the [SvelteKit example](../README.md#sveltekit-and-ssr).

Since v0.14.2, the private controller reads `initiallyLoaded` only when created. If your app relied on a change in row count to restart loading, use `resetKey` or `state.reset()` when switching lists.

## Controller state

`status` and `isFirstLoad` remain reactive and readable. Direct assignments fail type checking and can throw at runtime. Pick a method based on what your app is doing.

| Intent                             | Action                                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------------------------ |
| Start a request or retry a failure | `await state.load()` or `await state.retry()`. The loader sets `LOADING` itself.           |
| Mark a page as successful          | `state.loaded()` marks the list as having results and returns to `READY`.                  |
| Finish the list                    | Choose the [final-page outcome](#first-and-final-pages) based on whether you added rows.   |
| Show a recoverable failure         | `state.error(cause)` or throw from the handler.                                            |
| Start a fresh list                 | Clear your rows and cursor, then call `state.reset()`. This also clears preloaded history. |

Use an actual `LoaderState` in tests and wrappers. A plain object with the old public fields cannot stand in for the class. Omit the prop for a private controller when all updates happen inside `triggerLoad`.

`isReady`, `isLoading`, `isComplete` and `isError` reflect `status`. `hasResults` is the inverse of `isFirstLoad`. A handler can call `loaded()` or `error()` and keep awaiting work. During that time `isPending` stays true and the loader blocks duplicate requests. Use `canLoad` and `canRetry` for external buttons. They are false before mount and after unmount. After replacing a controller, wait for Svelte's `tick()` before calling the new one.

## Requests and cancellation

Since v0.9.0, `triggerLoad(state, signal)` receives the list's controller and a fresh `AbortSignal`. If your callback took an optional argument such as a page number, wrap it so the controller doesn't become that argument. For example, use `triggerLoad={() => fetchPage(nextPage)}`.

- Pass `signal` to `fetch`. Resetting the controller, replacing it, or unmounting aborts pending work. The loader ignores old returned results and rejections.
- Guard application writes after an `await`, including cursor updates and calls to `state.error()` in a `catch`. The same controller survives a reset, so a late write can affect the next request.
- A change to `resetKey` resets a reused controller using `Object.is` comparison. Prefer a stable query or ID over a newly created object. If the controller and key change together, the new controller keeps its own history. Clear your app’s rows and cursor when changing filters. `resetVersion` increments on reset. Use the signal to cover replacement and unmount too.
- `disabled` pauses observation, loads and retries while allowing pending work to finish. Use `manual` for one page per click, including the first. Manual mode skips observation and loop protection.

### Errors and retries

Thrown errors and rejected promises now pause automatic loading and offer a retry. Scrolling away and back will not retry a failed page. `load()` and `retry()` return `Promise<void>`, ignore unavailable actions and handle failures internally. Inspect `state.cause` or the error snippet for the original failure. The cause clears on retry, reset or another transition out of `ERROR`.

**The loader no longer calls `console.error`.** If you relied on automatic logs, handle reporting in your application. Here’s how to log a failure once and pass it to the retry UI.

```ts
const loadMore: LoadHandler = async (state, signal) => {
  try {
    const page = await fetchPage(signal)
    if (signal.aborted) return
    if (!page.length) return LoadResult.empty
    users.push(...page)
  } catch (cause) {
    if (signal.aborted) return
    console.error("Could not load users", cause)
    state.error(cause)
  }
}
```

### TypeScript and wrappers

Since v0.12.0, `LoadHandler` can return `void | LoadResult | Promise<void | LoadResult>`. If your wrapper expects `Promise<void>`, calls `.then()` directly or drops the result, update it to accept synchronous handlers and forward the outcome.

```ts
import type { LoadHandler } from "svelte-infinite"

function wrap(handler: LoadHandler): LoadHandler {
  return async (state, signal) => {
    return await handler(state, signal)
  }
}
```

- Replace `.then(state.loaded)` with `.then(() => state.loaded())` if you want to ignore a resolved object containing `complete: true`. Passing that object through marks the page as final.
- `.catch(state.error)` now stores the rejection as the cause. Check cancellation before writing to a shared controller.
- Import public types from `svelte-infinite`. Use `InfiniteLoaderProps` for wrappers, `LoadDirection` and `LoadStatus` for unions, and `LoaderMessages` and `LoopProtectionOptions` for shared settings. If you exhaustively handle directions, include `left` and `right`.

## Loop protection

Move all three options into one object. If you used both forms in v0.13 or v0.14, preserve the grouped value where both specified the same setting. JavaScript silently ignores removed props.

```diff
 <InfiniteLoader
   triggerLoad={loadMore}
-  loopMaxCalls={3}
-  loopDetectionTimeout={1500}
-  loopTimeout={4000}
+  loopProtection={{ maxCalls: 3, windowMs: 1500, cooldownMs: 4000 }}
 />
```

The default is five successful loads in a rolling 2,000 ms window followed by a 3,000 ms pause. v0.5.2 counted consecutive calls separated by short gaps. Only successful loads that leave the controller ready count toward the limit. This includes programmatic loads in automatic mode. A load exactly one window old drops out. After the pause the loader checks the target again.

Invalid or missing limits fall back **independently**. Use a positive safe integer for `maxCalls`, a positive finite `windowMs` and a `cooldownMs` between 1 and 2,147,483,647. To opt out, use `loopProtection={false}`. Changing limits preserves the current history and active pause. Resetting, disabling protection or switching to manual mode clears both. Use `isCoolingOff` or the `coolingOff` snippet to detect pauses instead of watching console output.

## Scrolling and layout

- **Short lists.** A visible target is checked again after a successful page. Several pages can load without another scroll. Signal the end explicitly when a page is empty. Returning nothing counts as success and can keep the loop running.
- **Nested containers.** The default root changed from the viewport to the nearest ancestor with `overflow: auto` or `scroll` on the loading axis. See the [scroll container rules](../README.md#scroll-containers) for wrappers that clip the other axis. Use `intersectionOptions={{ root: null }}` to restore viewport observation or pass an element to pin a specific container.
- **Preloading.** Bottom loading still starts 200px early. `distance` applies to the selected edge. Zero waits for intersection. Negative and non-finite values fall back to 200. An explicit `intersectionOptions.rootMargin` wins. If your wrapper sets the old bottom margin unconditionally, remove it before using another direction.
- **Direction.** Append for `bottom` or `right`. Prepend for `top` or `left` and keep stable row keys. The loader compensates for movement of a visible item, including native scroll anchoring. Since v0.14.2 it also looks inside `display: contents` wrappers and skips sticky and fixed headers. Remove any duplicate scroll adjustment in your app.
- **Markup.** With children, `class` applies to `.infinite-loader-wrapper`. Without children the wrapper disappears and the class applies to `.infinite-intersection-target`. Place a standalone loader at the correct edge yourself. For both ends, use two standalone loaders with separate controllers and cursors.

## Snippets, styling and tests

- Keep positional arguments. The old `error(retry)` snippet still works. Forward `disabled` from `error(retry, disabled, cause)` and `loadButton(load, disabled)` to custom buttons. Narrow `cause` from `unknown` before displaying anything. When replacing controllers, use the new callbacks. Saved callbacks from the old list do nothing.
- `loading`, `noResults`, `noData` and `coolingOff` still take no arguments. Snippets override `messages`. Blank labels fall back to English defaults. To hide a state, supply an empty snippet such as `{#snippet noData()}{/snippet}`.
- Review CSS and snapshots. The loading UI includes a decorative `.infinite-spinner` and visible text. The target is a polite live region with `aria-busy`, default errors use `role="alert"`, and built-in buttons use `type="button"` and preserve keyboard focus during requests. The cooldown text is now “Potential loop detected, please wait.”
- `unstyled` removes built-in styles and the spinner while keeping classes, messages and controls. Give the target a measurable size and supply your own row layout for horizontal scrolling.
- If you mock `IntersectionObserver`, expect disconnection and re-observation between loads. Deliver events to the current observer. Stale callbacks are ignored, and the last entry in a batch determines whether to load.

See the [API reference](../README.md#api) for all props, methods and defaults. For versions before v0.5.0, first review the [per-list controller change](https://github.com/ndom91/svelte-infinite/pull/12).
