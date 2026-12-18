import { LoaderState, LoadResult, type InfiniteLoaderProps } from "svelte-infinite"

let attempts = 0

export const props: InfiniteLoaderProps = {
  manual: true,
  loaderState: new LoaderState(),
  messages: { retry: "Try again", noData: "Finished" },
  loopProtection: { maxCalls: 2 },
  triggerLoad(state, signal) {
    if (signal.aborted) return
    if (++attempts === 1) return state.error()
    return LoadResult.lastPage
  }
}

// Check the declarations shipped in the tarball without changing the running example.
export function checkController(state: LoaderState) {
  // @ts-expect-error Only the loader can enter LOADING.
  state.status = "LOADING"
  // @ts-expect-error Result history is read-only.
  state.isFirstLoad = false
}
