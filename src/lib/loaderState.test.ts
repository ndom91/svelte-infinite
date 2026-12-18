import { describe, it, expect, beforeEach } from "vitest"
import { STATUS, LoaderState } from "./loaderState.svelte.js"

describe("LoaderState", () => {
  let state: LoaderState

  beforeEach(() => {
    state = new LoaderState()
  })

  it("initializes with correct default values", () => {
    expect(state.isFirstLoad).toBe(true)
    expect(state.status).toBe(STATUS.READY)
  })

  it("prevents direct status writes", () => {
    expect(Reflect.set(state, "status", STATUS.LOADING)).toBe(false)
    expect(state.isReady).toBe(true)
  })

  it.each(["READY", "COMPLETE", "ERROR"] as const)(
    "reflects %s in the status getters",
    (status) => {
      if (status === "COMPLETE") state.complete()
      if (status === "ERROR") state.error()
      expect(state.isReady).toBe(status === "READY")
      expect(state.isLoading).toBe(false)
      expect(state.isComplete).toBe(status === "COMPLETE")
      expect(state.isError).toBe(status === "ERROR")
    }
  )

  it("prevents direct writes to first-load history", () => {
    expect(Reflect.set(state, "isFirstLoad", false)).toBe(false)
    expect(state.hasResults).toBe(false)
  })

  it("tracks result history independently of the current status", () => {
    expect(new LoaderState({ initiallyLoaded: true }).hasResults).toBe(true)
    state.complete()
    expect(state.hasResults).toBe(false)
    state.reset()
    state.loaded()
    state.error()
    expect(state.hasResults).toBe(true)
    state.complete()
    expect(state.hasResults).toBe(true)
    state.reset()
    expect(state.hasResults).toBe(false)
  })

  describe("loaded()", () => {
    it("marks the first page as nonempty and complete in a single call", () => {
      state.loaded({ complete: true })
      expect(state.hasResults).toBe(true)
      expect(state.isComplete).toBe(true)
      state.reset()
      expect(state.hasResults).toBe(false)
      state.loaded({ complete: false })
      expect(state.hasResults).toBe(true)
      expect(state.isReady).toBe(true)
    })

    it("remains usable as a detached success callback", async () => {
      await Promise.resolve(42).then(state.loaded)
      expect(state.isReady).toBe(true)
      expect(state.hasResults).toBe(true)
    })

    it("sets isFirstLoad to false on first call", () => {
      state.loaded()

      expect(state.isFirstLoad).toBe(false)
    })

    it("keeps isFirstLoad false on subsequent calls", () => {
      state.loaded()
      state.loaded()

      expect(state.isFirstLoad).toBe(false)
    })

    it("sets status to READY", () => {
      state.error()
      state.loaded()

      expect(state.status).toBe(STATUS.READY)
    })
  })

  describe("complete()", () => {
    it("keeps isFirstLoad true so the loader can render noResults", () => {
      state.complete()

      expect(state.isFirstLoad).toBe(true)
    })

    it("does not change isFirstLoad after results have loaded", () => {
      state.loaded()
      state.complete()

      expect(state.isFirstLoad).toBe(false)
    })

    it("sets status to COMPLETE", () => {
      state.complete()

      expect(state.status).toBe(STATUS.COMPLETE)
    })
  })

  describe("reset()", () => {
    it("sets isFirstLoad to true", () => {
      state.loaded()
      state.reset()

      expect(state.isFirstLoad).toBe(true)
    })

    it("sets status to READY", () => {
      state.error()
      state.reset()

      expect(state.status).toBe(STATUS.READY)
    })
  })

  describe("error()", () => {
    it.each(["reset", "loaded", "complete"] as const)(
      "clears the original cause on %s",
      (action) => {
        const cause = { reason: "Offline" }
        state.error(cause)
        expect(state.cause).toBe(cause)
        state[action]()
        expect(state.cause).toBeUndefined()
      }
    )

    it("supports errors without a cause after a previous failure", () => {
      state.error("Failed")
      state.error()
      expect(state.cause).toBeUndefined()
    })

    it("sets status to ERROR", () => {
      state.error()

      expect(state.status).toBe(STATUS.ERROR)
    })
  })
})
