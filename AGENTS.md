# Working on svelte-infinite

This repository contains a Svelte 5 infinite scroll library and a SvelteKit demo.
Keep the published library small, free of runtime dependencies and usable without SvelteKit.

## Project map

- [src/lib/index.ts](src/lib/index.ts) exports the public API, `InfiniteLoader` and `LoaderState`.
- [InfiniteLoader.svelte](src/lib/InfiniteLoader.svelte) owns observation, request lifetime, loop protection and status snippets.
- [loaderState.svelte.ts](src/lib/loaderState.svelte.ts) owns reactive status, first-load state and reset versions.
- [scroll.ts](src/lib/scroll.ts) handles scroll containers, directional margins and position preservation.
- [src/routes](src/routes) contains the demo and its paginated API. The delay and occasional failures are intentional.
- Edit source files directly. The build regenerates `dist/` and `.svelte-kit/`.

## Development

Use Node.js 24.15+ within 24.x or Node.js 26+. Use the pnpm version pinned in
[package.json](package.json). Install with `pnpm install --frozen-lockfile` and run the demo with `pnpm dev`.

Keep the library compatible with the minimum Svelte peer version, currently 5.29.
Use runes, snippets and attachments. Access browser APIs only on the client.
Keep SvelteKit imports and demo-specific data fetching out of `src/lib`.

## Loader behavior to preserve

- Each list owns a separate controller. Both private and caller-supplied controllers must work.
- Pass the active controller and a fresh `AbortSignal` to `triggerLoad`. Preserve zero-argument callbacks.
- Allow one pending request per controller version, even if the callback calls `loaded()` before its promise settles.
- Abort on reset, controller replacement and unmount. An old request must never clear a newer retry or report an error for it.
- A changed `resetKey` and a manual `reset()` clear load history and cooldowns. Preserve a retry started in the same event.
- Preserve preloaded state on mount. Completion before any results shows `noResults`. After a successful or preloaded page it shows `noData`.
- In automatic mode, recheck after successful loads and cooldowns so short pages can fill the viewport. Pause on errors until retry or reset.
- `disabled` blocks new loads and retries while allowing pending work to finish. Manual mode skips observation and automatic loop detection.
- Explicit observer options take precedence. An omitted `root` selects the nearest scroll container on the loading axis. Explicit `null` selects the viewport.
- Top and left loads prepend items. Keep a visible keyed item in place, accounting for user scrolling, concurrent appends and native browser anchoring.
- Standalone loaders omit the wrapper. Keep custom classes, snippets and `unstyled` working in both layouts.
- Keep loading text accessible, hide decorative spinners from assistive technology and respect `prefers-reduced-motion`.

## Verification

Add regression tests for changed behavior. [vite.config.ts](vite.config.ts) selects the test environment by filename.

- Use `*.svelte.test.ts` for client component tests in jsdom. Reuse [the observer mock](src/test/observer.ts).
- Use `*.test.ts` for controller, API and server-rendering tests.
- Run `pnpm test run src/lib/InfiniteLoader.svelte.test.ts` for focused component checks.
- Verify layout and scrolling changes in a real browser. jsdom simulates geometry. Check nested containers, both axes and native anchoring where relevant.

For library changes, run the same checks as CI.

```sh
pnpm lint
pnpm check
pnpm test run
pnpm build
```

The build also packages the library and runs publint. For packaging changes,
inspect `npm pack --dry-run --ignore-scripts` for missing exports or included tests.

## Documentation and commits

Update [README.md](README.md) examples, prop defaults, snippet signatures and inline TypeScript docs with public API changes.
Keep the demo consistent with documented behavior. Prefer one conventional commit per feature, including its tests and docs.

## Releases

Only push release tags or publish with explicit user authorization. Follow the
[README release instructions](README.md#publishing-to-npm) and [publish workflow](.github/workflows/publish.yml).

- Use a patch for fixes and a minor for compatible features. Flag breaking changes and document migration steps.
- Choose an unused version. Push the version commit to `main` and verify it on the remote before pushing the matching signed `vX.Y.Z` tag.
- Never move a published tag. GitHub Actions publishes the verified tarball using npm trusted publishing and provenance.
- Confirm `build`, `publish` and `release` succeeded. Verify the GitHub Release and npm version. Registry processing can take several minutes.
- If GitHub Release creation fails after npm succeeds, rerun only the failed job. Preserve the existing tag and npm version.
