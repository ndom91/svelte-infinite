# Working on svelte-infinite

This repository contains a Svelte 5 infinite scroll library and a SvelteKit demo.
Keep the published library small, free of runtime dependencies and usable without SvelteKit.

## Project map

- [src/lib/index.ts](src/lib/index.ts) exports `InfiniteLoader`, `LoaderState`, `LoadResult` and the public types `InfiniteLoaderProps`, `LoaderMessages`, `LoopProtectionOptions`, `LoadHandler`, `LoadDirection` and `LoadStatus`.
- [types.ts](src/lib/types.ts) defines component props, snippets and options. `LoadHandler` lives alongside the controller and load results.
- [InfiniteLoader.svelte](src/lib/InfiniteLoader.svelte) owns observation, load eligibility and status snippets.
- [loopGuard.svelte.ts](src/lib/loopGuard.svelte.ts) tracks automatic loads and owns the cooldown timer.
- [loaderState.svelte.ts](src/lib/loaderState.svelte.ts) owns reactive status, first-load state, reset versions and request lifetime.
- [scroll.ts](src/lib/scroll.ts) handles scroll containers, directional margins and position preservation.
- [src/routes](src/routes) contains the demo and its paginated API. The delay and occasional failures are intentional. [DemoList.svelte](src/routes/lib/DemoList.svelte) is remounted for each example so requests and scroll positions stay independent.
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
- Accept synchronous and asynchronous handlers. Apply returned `LoadResult` values only to the current request while still loading. Explicit controller updates take precedence.
- Route controller `load()` and `retry()` through the same checks as the built-in controls. Disconnect on replacement or unmount. Keep `isPending` independent of the status while a handler is settling.
- Allow one pending request per controller version, even if the callback calls `loaded()` before its promise settles.
- Abort on reset, controller replacement and unmount. An old request must never clear a newer retry or report an error for it.
- A changed `resetKey` and a manual `reset()` clear load history and cooldowns. Preserve a retry started in the same event.
- Preserve preloaded state on mount. Completion before any results shows `noResults`. After a successful or preloaded page it shows `noData`.
- In automatic mode, recheck after successful loads and cooldowns so short pages can fill the viewport. Pause on errors until retry or reset.
- Use `loopProtection` for all loop settings. Disabling protection clears the cooldown and history without stopping observation.
- `disabled` blocks new loads and retries while allowing pending work to finish. Manual mode skips observation and automatic loop detection.
- Explicit observer options take precedence. An omitted `root` selects the nearest scroll container on the loading axis. Explicit `null` selects the viewport.
- Top and left loads prepend items. Keep a visible keyed item in place, accounting for user scrolling, concurrent appends and native browser anchoring.
- Standalone loaders omit the wrapper. Keep custom classes, snippets and `unstyled` working in both layouts.
- Snippets take precedence over `messages`. Keep loading text accessible, hide decorative spinners from assistive technology and respect `prefers-reduced-motion`.

## Verification

Add regression tests for changed behavior. [vite.config.ts](vite.config.ts) selects the test environment by filename.

- Use `*.svelte.test.ts` for client component tests in jsdom. Reuse [the observer mock](src/test/observer.ts).
- Use `*.test.ts` for controller, API and server-rendering tests.
- Run `pnpm test run src/lib/InfiniteLoader.svelte.test.ts` for core component checks or `pnpm test run src/lib/InfiniteLoader` to include controls, requests, scrolling, cooldowns and server rendering. Reuse [the reactive fixture](src/test/loader.svelte.ts) for client tests.
- Verify layout and scrolling changes in a real browser. jsdom simulates geometry. Check nested containers, both axes and native anchoring where relevant.

For library changes, run the same checks as [CI](.github/workflows/ci.yml). Pull requests, pushes to `main` and the release workflow share these checks.

```sh
pnpm lint
pnpm check
pnpm test run
pnpm build
pnpm size
pnpm exec playwright install chromium --only-shell
pnpm test:browser
pnpm test:compat
```

Chromium tests cover the [built demo](e2e/demo.spec.ts) and [scroll anchoring in custom layouts](e2e/scroll.spec.ts) using the packaged scroll helper. Rebuild before running them after edits. Use controlled responses for the demo’s intentionally unreliable endpoint. CI also installs Chromium’s OS dependencies with `--with-deps`.

After building, `pnpm size` measures the minified client bundle with built-in CSS and excludes the Svelte runtime. CI reports the result in the job summary and fails above 4.5 KiB gzipped. Review size changes before adjusting the budget in [scripts/size.mjs](scripts/size.mjs).

The compatibility check installs the packed library in temporary npm projects with Svelte 5.29.0 and the latest Svelte 5 allowed by npm. It checks TypeScript declarations, server rendering, hydration, automatic loading and retries without SvelteKit. CI tests the exact tarball prepared for publication. Run it after building, or pass an existing tarball to `pnpm test:compat`.

The build also packages the library and runs publint. For packaging changes,
inspect `npm pack --dry-run --ignore-scripts` for missing exports or included tests.

## Documentation and commits

Update [README.md](README.md) examples, prop defaults, snippet signatures and inline TypeScript docs with public API changes.
Keep the demo consistent with documented behavior. Prefer one conventional commit per feature, including its tests and docs.

## Releases

Only push release tags or publish with explicit user authorization.

### Publishing to npm

[Publish to npm and GitHub](.github/workflows/publish.yml) runs on new stable tags such as `v1.2.3`. Prerelease tags and updates to existing tags do not publish.

1. `build` checks that the commit is on `main` and the tag matches the package version. It runs lint, type checks, tests and a production build, then packs the library.
2. `publish` publishes that tarball with [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) and provenance.
3. After npm accepts the package, `release` creates a [GitHub Release](https://github.com/ndom91/svelte-infinite/releases) for the existing tag with generated release notes and a link to the exact npm version.

If only `release` fails, use **Re-run failed jobs** in GitHub Actions to retry without publishing to npm again. The job skips existing stable releases and leaves drafts and prereleases for manual review.

#### One-time setup

Restrict the GitHub `npm` environment to deployment tags matching `v*.*.*`. Limit who can create release tags with a repository ruleset. As an authenticated npm maintainer, authorize the workflow using a recent npm CLI with `npm trust` support.

```bash
npm trust github svelte-infinite --repo ndom91/svelte-infinite --file publish.yml --env npm --allow-publish
```

No npm token is needed in GitHub.

#### Release steps

Start from a clean, up-to-date `main` and choose an unused version. Use a patch for fixes and a minor for compatible features. Flag breaking changes and document migration steps.

Push the version commit to `main` and verify it on the remote before pushing the matching signed `vX.Y.Z` tag.

```bash
npm version minor --sign-git-tag # Use patch for a bug-fix release.
version=$(node -p "require('./package.json').version")
git push origin main
test "$(git ls-remote origin refs/heads/main | cut -f1)" = "$(git rev-parse HEAD)" || exit 1
git push origin "refs/tags/v$version"
```

If a tag already exists, choose a new unused version. Never move a published tag.

Confirm `build`, `publish` and `release` succeeded. Verify the GitHub Release and npm version. Registry processing can take several minutes.
