import { render } from "svelte/server"
import { expect, it, vi } from "vitest"
import { InfiniteLoader, LoaderState } from "./index.js"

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
