import type { PageServerLoad } from "./$types"
import { getPage } from "./lib/data.server"

export const load = (() => getPage()) satisfies PageServerLoad
