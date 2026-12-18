import { hydrate } from "svelte"
import { InfiniteLoader } from "svelte-infinite"
import { props } from "./props.ts"

hydrate(InfiniteLoader, { target: document.body, props, recover: false })
