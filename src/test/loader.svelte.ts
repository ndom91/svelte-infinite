import { afterEach, beforeEach, vi } from "vitest"
import { createRawSnippet, flushSync, mount, unmount } from "svelte"
import { SvelteSet } from "svelte/reactivity"
import {
  InfiniteLoader,
  LoaderState,
  type InfiniteLoaderProps,
  type LoadHandler
} from "../lib/index.js"
import { Observer } from "./observer"

const mounted = new SvelteSet<ReturnType<typeof mount>>()

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", Observer)
})

afterEach(async () => {
  for (const component of mounted) await unmount(component)
  mounted.clear()
  document.body.replaceChildren()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

export function renderLoader(
  overrides: Partial<Omit<InfiniteLoaderProps, "triggerLoad">> = {},
  target: HTMLElement = document.body
) {
  const triggerLoad = vi.fn<LoadHandler>(async () => {})
  const props = $state<InfiniteLoaderProps>(
    Object.defineProperties(
      {
        loaderState: new LoaderState(),
        triggerLoad,
        children: createRawSnippet(() => ({ render: () => "<span>List</span>" }))
      },
      Object.getOwnPropertyDescriptors(overrides)
    )
  )
  const component = mount(InfiniteLoader, { target, props })
  mounted.add(component)
  flushSync()
  return {
    props,
    triggerLoad,
    get loaderState() {
      const state = props.loaderState ?? triggerLoad.mock.calls[0]?.[0]
      if (!state) throw new Error("The private controller is available after its first load")
      return state
    },
    destroy() {
      mounted.delete(component)
      return unmount(component)
    }
  }
}
