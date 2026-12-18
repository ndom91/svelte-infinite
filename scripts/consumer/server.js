import { render } from "svelte/server"
import { InfiniteLoader } from "svelte-infinite"
import { props } from "./props.ts"

export const { body } = render(InfiniteLoader, { props })
