<script lang="ts">
  import { InfiniteLoader, type InfiniteLoaderProps } from "../lib/index.js"
  const props: InfiniteLoaderProps = $props()
  let visible = $state(true)

  export function hide() {
    visible = false
  }
</script>

{#if visible}
  <InfiniteLoader {...props} />
{/if}
