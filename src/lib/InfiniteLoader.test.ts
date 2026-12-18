import type { ComponentProps } from "svelte"
import { render } from "svelte/server"
import { expect, expectTypeOf, it, vi } from "vitest"
import {
  InfiniteLoader,
  LoaderState,
  LoadResult,
  type InfiniteLoaderProps,
  type LoaderMessages,
  type LoopProtectionOptions,
  type LoadDirection,
  type LoadStatus,
  type LoadHandler
} from "./index.js"

it.each([true, false])(
  "renders completed lists on the server (preloaded %s)",
  (initiallyLoaded) => {
    const loaderState = new LoaderState({ initiallyLoaded })
    loaderState.complete()
    const triggerLoad = vi.fn(async () => {})
    const { body } = render(InfiniteLoader, { props: { loaderState, triggerLoad } })
    expect(body).toContain(initiallyLoaded ? "No more data" : "No results")
    expect(triggerLoad).not.toHaveBeenCalled()
  }
)

it("exports the component and controller types from the package entry point", () => {
  expectTypeOf<ComponentProps<typeof InfiniteLoader>>().toEqualTypeOf<InfiniteLoaderProps>()
  expectTypeOf<InfiniteLoaderProps["triggerLoad"]>().toEqualTypeOf<LoadHandler>()
  expectTypeOf<LoadHandler>().toEqualTypeOf<
    (state: LoaderState, signal: AbortSignal) => void | LoadResult | Promise<void | LoadResult>
  >()
  expectTypeOf<() => void>().toExtend<LoadHandler>()
  expectTypeOf<() => Promise<void>>().toExtend<LoadHandler>()
  expectTypeOf(() => LoadResult.empty).toExtend<LoadHandler>()
  expectTypeOf(async () => LoadResult.lastPage).toExtend<LoadHandler>()
  expectTypeOf<() => symbol>().not.toExtend<LoadHandler>()
  expectTypeOf<InfiniteLoaderProps["messages"]>().toEqualTypeOf<LoaderMessages | undefined>()
  expectTypeOf<InfiniteLoaderProps["loopProtection"]>().toEqualTypeOf<
    LoopProtectionOptions | false | undefined
  >()
  expectTypeOf<
    Extract<keyof InfiniteLoaderProps, "loopMaxCalls" | "loopTimeout" | "loopDetectionTimeout">
  >().toBeNever()
  expectTypeOf<LoaderState["load"]>().toEqualTypeOf<() => Promise<void>>()
  expectTypeOf<LoaderState["retry"]>().toEqualTypeOf<() => Promise<void>>()
  expectTypeOf<LoadDirection>().toEqualTypeOf<"top" | "right" | "bottom" | "left">()
  expectTypeOf<LoadStatus>().toEqualTypeOf<"READY" | "LOADING" | "COMPLETE" | "ERROR">()
})

it("renders a nonempty final page without another request", () => {
  const loaderState = new LoaderState()
  loaderState.loaded({ complete: true })
  const triggerLoad = vi.fn(() => {})
  const { body } = render(InfiniteLoader, { props: { loaderState, triggerLoad } })
  expect(body).toContain("No more data")
  expect(triggerLoad).not.toHaveBeenCalled()
})

it("renders a custom empty message on the server without enabling controller actions", () => {
  const loaderState = new LoaderState()
  const triggerLoad = vi.fn(() => {})
  expect(loaderState.canLoad).toBe(false)
  loaderState.complete()
  const { body } = render(InfiniteLoader, {
    props: { loaderState, triggerLoad, messages: { noResults: "Nothing to show" } }
  })
  expect(body).toContain("Nothing to show")
  expect(triggerLoad).not.toHaveBeenCalled()
})
