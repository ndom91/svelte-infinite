import adapter from "@sveltejs/adapter-auto"
import { sveltekit } from "@sveltejs/kit/vite"
import { defineConfig } from "vitest/config"

const componentTests = "src/**/*.svelte.{test,spec}.{js,ts}"

export default defineConfig({
  plugins: [sveltekit({ adapter: adapter() })],
  test: {
    projects: [
      {
        extends: true,
        resolve: { conditions: ["browser"] },
        test: { name: "client", environment: "jsdom", include: [componentTests] }
      },
      {
        extends: true,
        test: {
          name: "server",
          include: ["src/**/*.{test,spec}.{js,ts}"],
          exclude: [componentTests]
        }
      }
    ]
  }
})
