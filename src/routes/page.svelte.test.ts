import { expect, it, vi } from "vitest"
import { flushSync, mount, unmount } from "svelte"
import Page from "./+page.svelte"
import { Observer } from "../test/observer"

it("shows the end of the list when one client page supplies all the rows", async () => {
  vi.stubGlobal("IntersectionObserver", Observer)
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(Response.json({ items: [{ id: 1, body: "Only item" }], totalCount: 1 }))
  )
  const component = mount(Page, {
    target: document.body,
    props: { data: { items: [], totalCount: 1 }, params: {}, form: null }
  })
  try {
    flushSync()
    Observer.current.intersect()
    await vi.waitFor(() => expect(document.body.textContent).toContain("Only item"))
    expect(document.body.textContent).toContain("No more data")
  } finally {
    await unmount(component)
    vi.unstubAllGlobals()
  }
})

it("retries at the SSR offset and completes after the final item", async () => {
  vi.stubGlobal("IntersectionObserver", Observer)
  const fetchPage = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 500 }))
    .mockResolvedValueOnce(Response.json({ items: [{ id: 1, body: "Second" }], totalCount: 2 }))
  vi.stubGlobal("fetch", fetchPage)
  const component = mount(Page, {
    target: document.body,
    props: {
      data: { items: [{ id: 0, body: "First" }], totalCount: 2 },
      params: {},
      form: null
    }
  })
  try {
    flushSync()
    expect(document.body.textContent).toContain("First")
    expect(document.body.textContent).toContain("1 / 2 loaded")
    Observer.current.intersect()
    await vi.waitFor(() =>
      expect(document.querySelector<HTMLButtonElement>("section button")).toBeTruthy()
    )
    expect(document.body.textContent).toContain("1 / 2 loaded")
    document.querySelector<HTMLButtonElement>("section button")!.click()
    await vi.waitFor(() => expect(document.body.textContent).toContain("No more data"))
    expect(document.body.textContent).toContain("Second")
    expect(document.body.textContent).toContain("2 / 2 loaded")
    expect(document.body.textContent).not.toContain("Scroll to load more")
    expect(fetchPage.mock.calls).toEqual([
      ["/api/data?skip=1", { signal: expect.any(AbortSignal) }],
      ["/api/data?skip=1", { signal: expect.any(AbortSignal) }]
    ])
  } finally {
    await unmount(component)
    vi.unstubAllGlobals()
  }
})

it("cancels the old example and starts manual loading from the server page", async () => {
  vi.stubGlobal("IntersectionObserver", Observer)
  const pending = Promise.withResolvers<Response>()
  const fetchPage = vi.fn<typeof fetch>().mockReturnValueOnce(pending.promise)
  vi.stubGlobal("fetch", fetchPage)
  const component = mount(Page, {
    target: document.body,
    props: { data: { items: [{ id: 0, body: "First" }], totalCount: 2 }, params: {}, form: null }
  })
  try {
    flushSync()
    Observer.current.intersect()
    flushSync()
    const signal = fetchPage.mock.calls[0][1]?.signal
    const manual = [...document.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "Manual"
    )!
    manual.click()
    flushSync()
    expect(signal?.aborted).toBe(true)
    pending.resolve(Response.json({ items: [{ id: 1, body: "Stale" }], totalCount: 2 }))
    await pending.promise
    expect(document.body.textContent).not.toContain("Stale")
    expect(fetchPage).toHaveBeenCalledOnce()
    const button = document.querySelector<HTMLButtonElement>("section button")!
    expect(button.textContent).toContain("Load more")
    fetchPage.mockResolvedValueOnce(
      Response.json({ items: [{ id: 1, body: "Second" }], totalCount: 2 })
    )
    button.click()
    await vi.waitFor(() => expect(document.body.textContent).toContain("2 / 2 loaded"))
    expect(fetchPage.mock.calls[1][0]).toBe("/api/data?skip=1")
  } finally {
    await unmount(component)
    vi.unstubAllGlobals()
  }
})
