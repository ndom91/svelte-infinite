import { expect, it, vi } from "vitest"
import type { RequestEvent } from "./$types"
import { GET } from "./+server"
import { getPage, TOTAL_COUNT } from "../../lib/data.server"

it.each(["limit=0", "limit=-1", "limit=2.5", "limit=201", "skip=-1", "skip=NaN"])(
  "rejects invalid pagination (%s)",
  async (query) => {
    const url = new URL(`https://example.test/api/data?${query}`)
    const response = await GET({ url } as RequestEvent)
    expect(response.status).toBe(400)
  }
)

it.each([
  [0.0499, 500],
  [0.05, 200]
])("simulates a failure only below the 5% threshold (roll %s)", async (roll, status) => {
  vi.useFakeTimers()
  const random = vi.spyOn(Math, "random").mockReturnValue(roll)
  try {
    const url = new URL("https://example.test/api/data?skip=20")
    const response = GET({ url } as RequestEvent)
    await vi.advanceTimersByTimeAsync(1000)
    expect((await response).status).toBe(status)
  } finally {
    random.mockRestore()
    vi.useRealTimers()
  }
})

it("trims the last page and returns no items after the end", () => {
  const { items } = getPage(TOTAL_COUNT - 2)
  expect(items.map((item) => item.id)).toEqual([TOTAL_COUNT - 2, TOTAL_COUNT - 1])
  expect(getPage(TOTAL_COUNT).items).toEqual([])
})
