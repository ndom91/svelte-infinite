export const directions = {
  top: { horizontal: false, prepend: true, marginIndex: 0 },
  right: { horizontal: true, prepend: false, marginIndex: 1 },
  bottom: { horizontal: false, prepend: false, marginIndex: 2 },
  left: { horizontal: true, prepend: true, marginIndex: 3 }
}

export function loadingMargin(direction: keyof typeof directions, distance?: number) {
  const margins = ["0px", "0px", "0px", "0px"]
  const pixels =
    distance !== undefined && Number.isFinite(distance) && distance >= 0 ? distance : 200
  margins[directions[direction].marginIndex] = `${pixels}px`
  return margins.join(" ")
}

export function findScrollContainer(node: Element, horizontal: boolean) {
  for (let parent = node.parentElement; parent; parent = parent.parentElement) {
    if (parent === document.body || parent === document.documentElement) break
    const style = getComputedStyle(parent)
    const overflow = horizontal ? style.overflowX : style.overflowY
    const value = overflow || style.overflow.split(" ").at(horizontal ? 0 : -1)
    if (value === "scroll") return parent
    if (value !== "auto") continue

    // Clipping the other axis computes visible to auto, even on a wrapper
    // that grows with its contents. Keep capped lists before they fill up.
    if (
      (horizontal ? style.overflowY : style.overflowX) === "hidden" &&
      (horizontal ? style.maxWidth : style.maxHeight) === "none" &&
      (horizontal
        ? parent.scrollWidth <= parent.clientWidth
        : parent.scrollHeight <= parent.clientHeight)
    )
      continue
    return parent
  }
  return null
}

export function trackPosition(target: Element, scroller: Element | Document, horizontal: boolean) {
  const root =
    scroller instanceof Document
      ? (scroller.scrollingElement ?? scroller.documentElement)
      : scroller
  const edge = horizontal ? "left" : "top"
  const size = horizontal ? "width" : "height"
  const scroll = horizontal ? "scrollLeft" : "scrollTop"
  const extent = horizontal ? "scrollWidth" : "scrollHeight"
  // In RTL scrollLeft already measures from the right, with negative offsets.
  const rtl = horizontal && getComputedStyle(root).direction === "rtl"
  const endOffset = () => (rtl ? 0 : root[extent])
  const viewportStart = () =>
    scroller instanceof Document ? 0 : root.getBoundingClientRect()[edge]
  const start = viewportStart()
  const end = start + (horizontal ? root.clientWidth : root.clientHeight)

  // Look inside list containers as well as directly rendered rows.
  const anchors: { node: Element; offset: number }[] = []
  function findAnchors(first: Element | null) {
    for (let node = first; node; node = node.nextElementSibling) {
      const rect = node.getBoundingClientRect()
      if (!rect[size]) {
        // A display: contents wrapper has no box, but its rows can be visible.
        if (node.firstElementChild && getComputedStyle(node).display === "contents") {
          findAnchors(node.firstElementChild)
          if (anchors.length) return
        }
        continue
      }
      if (rect[edge] + rect[size] <= start || rect[edge] >= end) continue
      // Pinned elements and their descendants don't move with the rows.
      const { position } = getComputedStyle(node)
      if (position === "sticky" || position === "fixed") continue
      findAnchors(node.firstElementChild)
      // A conditional child can disappear while its row survives. Skip lone
      // list wrappers, which stay put when the rows inside them are replaced.
      if (!anchors.length || node !== first || node.nextElementSibling) {
        anchors.push({ node, offset: rect[edge] - start })
      }
      return
    }
  }

  findAnchors(target.nextElementSibling)
  let distanceFromEnd = endOffset() - root[scroll]
  // The reader can keep scrolling while the request is in flight.
  const savePosition = () => {
    const start = viewportStart()
    for (const anchor of anchors) anchor.offset = anchor.node.getBoundingClientRect()[edge] - start
    distanceFromEnd = endOffset() - root[scroll]
  }
  scroller.addEventListener("scroll", savePosition)

  return {
    scroller,
    stop: () => scroller.removeEventListener("scroll", savePosition),
    restore() {
      // Only compensate for movement the browser didn't already handle.
      const anchor = anchors.find(({ node }) => node.isConnected)
      const next = anchor
        ? root[scroll] + anchor.node.getBoundingClientRect()[edge] - viewportStart() - anchor.offset
        : endOffset() - distanceFromEnd
      // CSS smooth scrolling would leave the target visible when observation resumes.
      if (root.scrollTo) root.scrollTo({ [edge]: next, behavior: "instant" })
      else root[scroll] = next
    }
  }
}
