<script>
  import { InfiniteLoader, LoadResult } from "svelte-infinite"
  import { props } from "./props.ts"

  let rows = $state(0)

  function loadPage() {
    rows++
    return LoadResult.lastPage
  }
</script>

<InfiniteLoader {...props} />
<InfiniteLoader initiallyLoaded={rows > 0} triggerLoad={loadPage}>
  <p>Rows loaded: {rows}</p>
</InfiniteLoader>
