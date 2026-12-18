import type { ComponentProps } from "svelte"
import InfiniteLoader from "./InfiniteLoader.svelte"
import { LoaderState } from "./loaderState.svelte.js"

export { InfiniteLoader, LoaderState }

export type { LoadHandler } from "./loaderState.svelte.js"
export type InfiniteLoaderProps = ComponentProps<typeof InfiniteLoader>
export type LoadDirection = NonNullable<InfiniteLoaderProps["direction"]>
export type LoadStatus = LoaderState["status"]
