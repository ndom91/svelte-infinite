export const FAILURE_PERCENT = 5

export const examples = [
  { name: "Feed", hint: "Scroll to load more." },
  { name: "Chat", hint: "Scroll up for older messages." },
  { name: "Cards", hint: "Scroll right." },
  { name: "Manual", hint: "Scroll down and click Load more." }
] as const

export type Example = (typeof examples)[number]
