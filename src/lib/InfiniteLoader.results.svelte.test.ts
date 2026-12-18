import { tick } from "svelte"
import { expect, it } from "vitest"
import { LoadResult, type LoadHandler } from "./index.js"
import { Observer } from "../test/observer"
import { renderLoader } from "../test/loader.svelte.js"

it.each([false, true])(
  "stops on an empty page and preserves existing results (preloaded %s)",
  async (initiallyLoaded) => {
    const { triggerLoad } = renderLoader({ loaderState: undefined, initiallyLoaded })
    triggerLoad.mockReturnValue(LoadResult.empty)
    Observer.current.intersect()
    await tick()
    expect(document.body.textContent).toContain(initiallyLoaded ? "No more data" : "No results")
    Observer.current.intersect()
    expect(triggerLoad).toHaveBeenCalledOnce()
  }
)

it("rechecks after a successful page and stops on a later empty page", async () => {
  const { triggerLoad, loaderState } = renderLoader()
  triggerLoad.mockResolvedValueOnce(LoadResult.loaded).mockResolvedValueOnce(LoadResult.empty)
  Observer.current.intersect()
  await tick()
  expect(loaderState.isReady).toBe(true)
  expect(loaderState.hasResults).toBe(true)
  Observer.current.intersect()
  await tick()
  expect(document.body.textContent).toContain("No more data")
})

it("exposes only the three page outcomes and preserves the shared final-page symbol", () => {
  expect(Object.keys(LoadResult).sort()).toEqual(["empty", "lastPage", "loaded"])
  expect(LoadResult.lastPage).toBe(Symbol.for("svelte-infinite.complete"))
})

it("counts a single nonempty page as results in manual mode", async () => {
  const { triggerLoad, loaderState } = renderLoader({ manual: true })
  triggerLoad.mockResolvedValueOnce(LoadResult.lastPage)
  document.querySelector("button")!.click()
  await tick()
  expect(loaderState.hasResults).toBe(true)
  expect(document.body.textContent).toContain("No more data")
  expect(document.querySelector("button")).toBeNull()
})

it("keeps explicit controller updates when the handler also returns a result", async () => {
  const { triggerLoad, loaderState } = renderLoader()
  triggerLoad
    .mockImplementationOnce((state) => {
      state.error("offline")
      return LoadResult.lastPage
    })
    .mockImplementationOnce((state) => {
      state.complete()
      return LoadResult.loaded
    })
  Observer.current.intersect()
  await tick()
  expect(loaderState.cause).toBe("offline")
  document.querySelector("button")!.click()
  await tick()
  expect(document.body.textContent).toContain("No results")
})

it.each(["complete", true, { complete: true }, Symbol("empty")])(
  "ignores unrelated JavaScript return values (%s)",
  async (value) => {
    const { triggerLoad, loaderState } = renderLoader()
    triggerLoad.mockImplementationOnce((() => value) as unknown as LoadHandler)
    Observer.current.intersect()
    await tick()
    expect(loaderState.isReady).toBe(true)
    expect(loaderState.hasResults).toBe(true)
  }
)
