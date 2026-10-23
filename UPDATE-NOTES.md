# Update Notes

## Update #6 — October 14, 2026

### Added

- Added the provided circular profile image to the sidebar with a “Made by 3Zane” credit.
- Added a Discord server link with an icon to the sidebar.
- Added a themed Ready/Processing indicator and subtle glow while asset processing is active.

### Improved

- Increased multi-asset download concurrency from four to six while preserving input-order file delivery.
- Restyled the Live Status recent-activity panel and rows to match the navy/blue dashboard palette.
- Updated the asset input placeholder, focus treatment, progress bar, and process log styling with restrained blue/silver gradients.
- Darkened the shared web and desktop dashboard background and softened the title gradient.
- Added smoother loading and dashboard transitions for the access-key and desktop startup flows.

### Fixed

- Removed the sidebar caption “Global anonymous totals from completed asset requests.”
- Shortened the asset ID counter and helper copy to make the download form easier to scan.
- Kept the activity and download process indicators aligned with the current shared dashboard theme.

### Validation

- Full automated test suite: 72 tests passed.
- Focused UI/branding checks and JavaScript syntax checks passed.

## Update #8 — October 23, 2026

### Fixed

- Fixed typo in the Roblox Open Cloud asset description: `"Reuploadt by 3Zane"` → `"Reuploaded by 3Zane"` — this string is sent publicly to the Roblox API on every publish.
- Fixed `statusStore.recordActivity` being passed as a detached method, which caused `this` to be lost and activity recording to silently fail.
- Fixed `app.whenReady()` promise chain in the Electron main process: the `activate` listener was being registered even after a startup error called `app.quit()`.
- Fixed `dashboardReady` promise never settling if the main window was closed before `ready-to-show` fired, causing a potential memory leak and hanging awaits.
- Fixed `res.end(null)` in the download error handler — replaced with `res.end(undefined)` to avoid undefined behavior in Node.js writable streams.
- Removed unreachable `throw` at the end of the asset download retry loop (dead code).
- Removed invalid fallback URL `auth.roblox.com/v1/users/0` from `whoAmI()` in the asset reader — user ID 0 is not a valid Roblox account.

### Improved

- Extracted shared `sendJson`, `sameOrigin`, and `getClientIp` helpers into `api/_helpers.js` — previously duplicated across all four API route handlers.
- Extracted shared `ASSET_TYPES` constant into `electron/asset-types.cjs` — previously duplicated between `open-cloud-assets.cjs` and `published-asset-library.cjs`.
- `MAX_ASSETS` in `api/inspect.js` is now imported from `api/download.js` instead of being a separate hardcoded copy.
- Removed `MAX_RECENT_ACTIVITY` from the `pipeline/live-status.js` public exports — it is an internal constant and was not used by any production code outside that file.
- Added explicit `maxDuration` configuration for `api/access.js` and `api/status.js` in `vercel.json` so all four serverless functions have documented timeout settings.

### Validation

- Full automated test suite: 117 tests passed, 0 failures.

## Update #7 — October 14, 2026

### Added

- Added background update checks on launch and every 30 minutes for installed Windows builds.
- Added an update-ready prompt with **Restart now** and **Later** options. Restarting installs the staged update and reopens the app; choosing Later installs it on the next app exit.

### Notes

- Automatic in-app updates are supported by the installed NSIS setup build. The portable executable/ZIP must be updated manually.
