import { createRawSnippet, flushSync } from "svelte"
import { expect, it, vi } from "vitest"
import { LoadResult, type LoaderMessages } from "./index.js"
import { renderLoader } from "../test/loader.svelte.js"

it("uses reactive labels for loading, retrying and completing a manual list", async () => {
  const messages: LoaderMessages = {
    loading: "Fetching",
    loadMore: "Next",
    error: "Could not load <data>",
    retry: "Try again",
    noData: "That's all"
  }
  const { loaderState, props, triggerLoad } = renderLoader({ messages, manual: true })
  const button = () => document.querySelector("button")!
  expect(button().textContent).toContain("Next")
  const request = Promise.withResolvers<void>()
  triggerLoad.mockReturnValueOnce(request.promise)
  const pending = loaderState.load()
  flushSync()
  expect(document.body.textContent).toContain("Fetching")
  expect(document.querySelector(".infinite-spinner")?.getAttribute("aria-hidden")).toBe("true")
  loaderState.error()
  request.resolve()
  await pending
  expect(document.querySelector('[role="alert"]')?.textContent).toContain("Could not load <data>")
  expect(document.querySelector("data")).toBeNull()
  expect(button().textContent).toContain("Try again")
  props.messages = { ...messages, retry: "Again" }
  flushSync()
  expect(button().textContent).toContain("Again")
  triggerLoad.mockReturnValueOnce(LoadResult.lastPage)
  await loaderState.retry()
  expect(document.body.textContent).toContain("That's all")
})

it("keeps accessible defaults for blank messages and prioritizes snippets", async () => {
  const { loaderState, triggerLoad } = renderLoader({
    manual: true,
    children: undefined,
    unstyled: true,
    messages: { loading: " ", noResults: "None", loadMore: "" },
    noResults: createRawSnippet(() => ({ render: () => "<span>Nothing here</span>" }))
  })
  expect(document.body.textContent).toContain("Load more")
  triggerLoad.mockReturnValueOnce(LoadResult.empty)
  const pending = loaderState.load()
  flushSync()
  expect(document.body.textContent).toContain("Loading...")
  await pending
  expect(document.body.textContent).toContain("Nothing here")
  expect(document.body.textContent).not.toContain("None")
})

it("uses custom cooldown text without changing the pause", async () => {
  vi.useFakeTimers()
  const { loaderState } = renderLoader({
    messages: { coolingOff: "Pausing" },
    loopProtection: { maxCalls: 1 }
  })
  await loaderState.load()
  expect(document.body.textContent).toContain("Pausing")
  expect(loaderState.canLoad).toBe(false)
})

it("trims reactive overrides and restores defaults when they become blank", () => {
  const { props } = renderLoader({ manual: true, messages: { loadMore: "  Continue  " } })
  const button = document.querySelector("button")!
  expect(button.textContent).toBe("Continue")
  props.messages!.loadMore = "  "
  flushSync()
  expect(button.textContent).toBe("Load more")
})
