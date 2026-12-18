<script lang="ts">
  import type { LayoutProps } from "./$types"
  import "../global.css"

  const { children }: LayoutProps = $props()
</script>

{@render children()}
