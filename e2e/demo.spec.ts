import { expect, test, type Page } from "@playwright/test"

const api = "**/api/data?*"
const nextPage = {
  items: Array.from({ length: 20 }, (_, i) => ({ id: i + 20, body: `Next item ${i + 20}.` })),
  totalCount: 200
}

function list(page: Page) {
  return page.getByRole("region", { name: "Infinite scrolling demo" })
}

test.beforeEach(async ({ page }) => {
  await page.goto("/")
  await expect(list(page).getByRole("article")).toHaveCount(20)
  await page.evaluate(() => document.fonts.ready)
})

test("loads at the bottom of the nested feed and retries the same offset", async ({ page }) => {
  await expect(page.getByText("Each request has a 5% chance of a simulated error.")).toBeVisible()
  const offsets: string[] = []
  await page.route(api, (route) => {
    offsets.push(new URL(route.request().url()).search)
    return offsets.length === 1 ? route.fulfill({ status: 500 }) : route.fulfill({ json: nextPage })
  })
  await list(page).press("End")
  await page.getByRole("button", { name: "Try again" }).click()
  await expect(list(page).getByRole("article")).toHaveCount(40)
  expect(offsets).toEqual(["?skip=20", "?skip=20"])
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})

for (const anchoring of ["auto", "none"]) {
  test(`keeps a visible message in place as older messages arrive (overflow-anchor: ${anchoring})`, async ({
    page
  }) => {
    // An odd page size also catches bubbles changing sides based on row index.
    const items = nextPage.items.slice(0, 19)
    const response = Promise.withResolvers<void>()
    await page.route(api, async (route) => {
      await response.promise
      await route.fulfill({ json: { ...nextPage, items } })
    })
    await page.getByRole("button", { name: "Chat" }).click()
    const chat = list(page)
    await expect.poll(() => chat.evaluate((el) => el.scrollTop)).toBeGreaterThan(500)
    await chat.evaluate((el, mode) => {
      el.style.overflowAnchor = mode
      el.scrollTop = 180
    }, anchoring)
    await expect(chat.getByText("Loading...")).toBeVisible()
    const message = chat.getByRole("article").nth(4)
    const text = await message.innerText()
    await chat.evaluate(
      (el) =>
        new Promise<void>((resolve) => {
          el.addEventListener("scroll", () => resolve(), { once: true })
          el.scrollTop += 55
        })
    )
    await expect(message).toBeInViewport()
    const before = (await message.locator("p").boundingBox())!
    response.resolve()
    await expect(chat.getByRole("article")).toHaveCount(20 + items.length)
    const same = chat.getByRole("article").nth(4 + items.length)
    expect(await same.innerText()).toBe(text)
    const after = (await same.locator("p").boundingBox())!
    expect(after.x).toBe(before.x)
    expect(Math.abs(after.y - before.y)).toBeLessThan(1)
  })
}

test("scrolls cards horizontally on a narrow screen without moving the page", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 720 })
  await page.route(api, (route) => route.fulfill({ json: nextPage }))
  await page.getByRole("button", { name: "Cards" }).click()
  await page.getByRole("button", { name: "Scroll right" }).click()
  await expect.poll(() => list(page).evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)
  await list(page).evaluate((el) => (el.scrollLeft = el.scrollWidth))
  await expect(list(page).getByRole("article")).toHaveCount(40)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
})

test("switching examples aborts a pending fetch and manual loading waits for a click", async ({
  page
}) => {
  const pending = Promise.withResolvers<void>()
  await page.route(api, (route) => route.fulfill({ json: nextPage }))
  await page.route(
    api,
    async (route) => {
      await pending.promise
      await route.fulfill({ json: nextPage })
    },
    { times: 1 }
  )
  const failed = page.waitForEvent("requestfailed", (request) =>
    request.url().includes("/api/data?skip=20")
  )
  await list(page).press("End")
  await expect(list(page).getByText("Loading...")).toBeVisible()
  await page.getByRole("button", { name: "Manual" }).click()
  await failed
  pending.resolve()
  const button = page.getByRole("button", { name: "Load more" })
  await button.scrollIntoViewIfNeeded()
  await expect(list(page).getByRole("article")).toHaveCount(20)
  await button.press("Enter")
  await expect(list(page).getByRole("article")).toHaveCount(40)
  await expect(button).toBeFocused()
})
