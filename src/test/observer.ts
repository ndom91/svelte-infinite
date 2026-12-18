import { vi } from "vitest"

export class Observer {
  static current: Observer
  private static targets = new WeakMap<Element, Observer>()

  static forTarget(target: Element) {
    const observer = Observer.targets.get(target)
    if (!observer) throw new Error("Target has not been observed")
    return observer
  }

  disconnect = vi.fn()
  observe = vi.fn((target: Element) => {
    Observer.targets.set(target, this)
  })

  constructor(
    private callback: (entries: Pick<IntersectionObserverEntry, "isIntersecting">[]) => void,
    readonly options: IntersectionObserverInit
  ) {
    Observer.current = this
  }

  intersect(...states: boolean[]) {
    this.callback((states.length ? states : [true]).map((isIntersecting) => ({ isIntersecting })))
  }
}
