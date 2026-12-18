import type { ComponentProps } from "svelte"
import InfiniteLoader from "./InfiniteLoader.svelte"
import { LoaderState } from "./loaderState.svelte.js"

export { InfiniteLoader, LoaderState }

export { LoadResult, type LoadHandler } from "./loaderState.svelte.js"

/** All props and snippets accepted by InfiniteLoader. */
export type InfiniteLoaderProps = ComponentProps<typeof InfiniteLoader>

/** Edge of the list that triggers loading. */
export type LoadDirection = NonNullable<InfiniteLoaderProps["direction"]>

/** Possible values of LoaderState.status. */
export type LoadStatus = LoaderState["status"]

/** Optional text overrides for the built-in messages and buttons. */
export type LoaderMessages = NonNullable<InfiniteLoaderProps["messages"]>

/** Settings for automatic loop detection and cooldowns. */
export type LoopProtectionOptions = Exclude<
  InfiniteLoaderProps["loopProtection"],
  false | undefined
>
