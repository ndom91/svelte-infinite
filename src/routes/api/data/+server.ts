import type { RequestHandler } from "./$types"
import { FAILURE_PERCENT } from "../../lib/demo"
import { getPage, LOAD_LIMIT, TOTAL_COUNT } from "../../lib/data.server"

export const GET: RequestHandler = async ({ url }) => {
  const skip = Number(url.searchParams.get("skip") ?? 0)
  const limit = Number(url.searchParams.get("limit") ?? LOAD_LIMIT)

  if (
    !Number.isSafeInteger(skip) ||
    skip < 0 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > TOTAL_COUNT
  ) {
    return new Response("Invalid pagination parameters", { status: 400 })
  }

  // Simulate latency and intermittent errors so the demo exercises the retry UI.
  await new Promise((resolve) => setTimeout(resolve, 1000))
  if (Math.random() < FAILURE_PERCENT / 100) return new Response(null, { status: 500 })

  return Response.json(getPage(skip, limit))
}
