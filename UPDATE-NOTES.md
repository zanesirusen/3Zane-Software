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

## Update #7 — October 14, 2026

### Added

- Added background update checks on launch and every 30 minutes for installed Windows builds.
- Added an update-ready prompt with **Restart now** and **Later** options. Restarting installs the staged update and reopens the app; choosing Later installs it on the next app exit.

### Notes

- Automatic in-app updates are supported by the installed NSIS setup build. The portable executable/ZIP must be updated manually.
