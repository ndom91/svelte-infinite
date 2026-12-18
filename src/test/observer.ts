import { vi } from "vitest"

export class Observer {
  static current: Observer
  disconnect = vi.fn()
  observe = vi.fn()

  constructor(
    private callback: (entries: Pick<IntersectionObserverEntry, "isIntersecting">[]) => void,
    readonly options: IntersectionObserverInit
  ) {
    Observer.current = this
  }

  intersect(isIntersecting = true) {
    this.callback([{ isIntersecting }])
  }
}
