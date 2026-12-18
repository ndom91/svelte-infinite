import { loremIpsum } from "./lorem"

export const LOAD_LIMIT = 20
export const TOTAL_COUNT = 200
const sentences = loremIpsum
  .split(".")
  .map((sentence) => sentence.trim())
  .filter(Boolean)

export function getPage(skip = 0, limit = LOAD_LIMIT) {
  const length = Math.max(0, Math.min(limit, TOTAL_COUNT - skip))
  const items = Array.from({ length }, (_, index) => {
    const id = skip + index
    const body = Array.from(
      { length: 6 },
      (_, offset) => sentences[(id + offset) % sentences.length]
    ).join(". ")
    return { id, body: body + "." }
  })
  return { items, totalCount: TOTAL_COUNT }
}
