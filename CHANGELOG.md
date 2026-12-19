# Changelog

## 1.1.1 (2026-12-19)

### Fixed

- **changelog:** keep each entry on one flowing line on narrow screens (fe110de)

## 1.1.0 (2026-12-19)

### Added

- **icon:** add a new app icon with install manifest and touch icons (ec094b9)
- **settings:** show the developer next to the version (de13a1a)
- **theme:** add switchable themes and a custom accent color without green (4986fb9)
- **match:** tint the match header with each crest color and show a kickoff countdown (b0da33a)
- **settings:** show the installed version and link to the changelog (0dac9ab)
- **changelog:** add a What is new page in English and Arabic (0057e73)
- **version:** expose the app version from package.json to the interface (8143b0a)
- **changelog:** add the changelog data file (e415f2c)
- **settings:** move the language switch out of the top bar (68f009e)
- **theme:** replace orange and black with a violet and sky palette (eaa0bff)

### Fixed

- **rtl:** keep match minutes and clocks left to right in Arabic (8c9ee42)
- **dev:** use the database binding from wrangler.toml so local sign-in works (2630be5)
- **tabs:** mark the selected tab with a tinted pill instead of an underline (92a0123)
- **lineups:** read the coach id so the coach photo can load (4db01f5)
- **tables:** fit the standings on phones by hiding extra columns (55b20ee)
- **news:** use a single column for stories that have no image (ad48bf9)
- **state:** explain when the data service is not configured instead of a generic error (6750cd7)

### Changed

- **styles:** split the stylesheet into per-area files (81896d5)

### Style

- **match:** mark home and away events with different accent colors (9e9cfec)
- **api:** wrap the long state update line (01da27e)
