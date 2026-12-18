import { expect, it } from "vitest"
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

it("trims the last page and returns no items after the end", () => {
  const { items } = getPage(TOTAL_COUNT - 2)
  expect(items.map((item) => item.id)).toEqual([TOTAL_COUNT - 2, TOTAL_COUNT - 1])
  expect(getPage(TOTAL_COUNT).items).toEqual([])
})
