import type { Snippet } from "svelte"
import type { LoadHandler, LoaderState } from "./loaderState.svelte.js"
import type { directions } from "./scroll.js"

/** Edge of the list that triggers loading. */
export type LoadDirection = keyof typeof directions

/** Possible values of LoaderState.status. */
export type LoadStatus = LoaderState["status"]

/** Invalid or omitted limits fall back to their individual defaults. */
export type LoopProtectionOptions = {
  /** Successful loads that trigger a pause. Positive safe integer, defaults to 5. */
  maxCalls?: number
  /** Rolling window in milliseconds. Positive and finite, defaults to 2000. */
  windowMs?: number
  /** Pause in milliseconds, from 1 to 2147483647. Defaults to 3000. */
  cooldownMs?: number
}

/** Optional text overrides for the built-in messages and buttons. */
export type LoaderMessages = {
  /** @default "Loading..." */
  loading?: string
  /** @default "No results" */
  noResults?: string
  /** @default "No more data" */
  noData?: string
  /** @default "Potential loop detected, please wait." */
  coolingOff?: string
  /** @default "Oops, something went wrong" */
  error?: string
  /** @default "Retry" */
  retry?: string
  /** @default "Load more" */
  loadMore?: string
}

/** All props and snippets accepted by InfiniteLoader. */
export type InfiniteLoaderProps = {
  /** Classes for the wrapper, or the target when used standalone. */
  class?: string
  /**
   * Append at the bottom or right, or prepend at the top or left.
   * @default "bottom"
   */
  direction?: LoadDirection
  /**
   * Start loading this many pixels before the active edge. Use 0 to wait for intersection.
   * An explicit intersectionOptions.rootMargin takes precedence.
   * @default 200
   */
  distance?: number
  /**
   * Pause new loads and retries while letting pending work finish.
   * @default false
   */
  disabled?: boolean
  /**
   * Load one page per click, including the first. Skips observation and loop detection.
   * @default false
   */
  manual?: boolean
  /** Custom manual control. Use load as the click handler and forward disabled to the button. */
  loadButton?: Snippet<[load: () => Promise<void>, disabled: boolean]>
  /** A change by Object.is resets a reused controller. A new controller keeps its own state. */
  resetKey?: unknown
  /** Load one page synchronously or asynchronously. Return a LoadResult or update the controller. Throw to offer a retry. */
  triggerLoad: LoadHandler
  /** Configure automatic loop protection. Pass false to disable it. */
  loopProtection?: false | LoopProtectionOptions
  /** Native observer settings. The nearest scroll container is detected unless root is set. Use null for the viewport. */
  intersectionOptions?: IntersectionObserverInit
  /** One controller per list. Omit to use a private instance passed to triggerLoad. */
  loaderState?: LoaderState
  /**
   * Mark the private controller as having existing rows on mount. An explicit controller supplies its own state.
   * @default false
   */
  initiallyLoaded?: boolean
  /** Plain text for built-in UI. Snippets take priority and blank labels use the defaults. */
  messages?: LoaderMessages
  /** List content. Omit to render just the target and status UI next to your list. */
  children?: Snippet
  /** Replaces the default spinner and loading text while loading. */
  loading?: Snippet
  /** Shown when loading completes without any successful or preloaded page. */
  noResults?: Snippet
  /** Shown when loading completes after a successful or preloaded page. */
  noData?: Snippet
  /** Shown while automatic loading pauses after reaching the loop protection limit. */
  coolingOff?: Snippet
  /** Call retry to try again, forward disabled to your button and narrow the optional failure cause before displaying it. */
  error?: Snippet<[retry: () => Promise<void>, disabled: boolean, cause: unknown]>
  /**
   * Omit built-in styles and the decorative spinner. Class names and snippets are preserved.
   * @default false
   */
  unstyled?: boolean
}
