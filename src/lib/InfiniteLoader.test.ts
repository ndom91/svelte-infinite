import { render } from "svelte/server"
import { expect, expectTypeOf, it, vi } from "vitest"
import {
  InfiniteLoader,
  LoaderState,
  type InfiniteLoaderProps,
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
  expectTypeOf<InfiniteLoaderProps["triggerLoad"]>().toEqualTypeOf<LoadHandler>()
  expectTypeOf<LoadHandler>().toEqualTypeOf<
    (state: LoaderState, signal: AbortSignal) => void | Promise<void>
  >()
  expectTypeOf<() => void>().toExtend<LoadHandler>()
  expectTypeOf<() => Promise<void>>().toExtend<LoadHandler>()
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
