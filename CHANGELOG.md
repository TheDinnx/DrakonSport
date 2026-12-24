# Changelog

## 1.9.3 (2026-12-24)

### Fixed

- **ui:** spread the effects again after a resize and enlarge the GitHub title (087e813)

## 1.9.2 (2026-12-24)

### Fixed

- **ui:** transparent icon background and a blue website link (05ce819)

## 1.9.1 (2026-12-24)

### Fixed

- **ui:** the icon background follows the theme and pictures refresh sooner (08054fb)

## 1.9.0 (2026-12-24)

### Added

- **account:** keep the profile picture in step with Google and GitHub (4408b1d)

## 1.8.4 (2026-12-24)

### Fixed

- **ui:** gray background for the app icon (1fba10f)

## 1.8.3 (2026-12-24)

### Fixed

- **ui:** new app icon (8bf51ec)

## 1.8.2 (2026-12-21)

### Fixed

- **ui:** dragon and football app icon (fcb8134)

## 1.8.1 (2026-12-21)

### Fixed

- **ui:** spinning ring around the logo and a larger developer picture (848a031)
- **ui:** replace the app icon (d573e97)

## 1.8.0 (2026-12-21)

### Added

- **auth:** paste the code, send it automatically and open the authenticator app (91ef1fd)
- **ui:** new dragon logo that stays still (63bc9f2)
- **settings:** show favorites as closed lists (52fd0a6)
- **news:** add to favorites from inside the story (f71fa4c)

### Fixed

- **players:** remove the full size photo button (6b4c634)
- **ui:** thinner scrollbars (46a8a69)
- **favorites:** remove the favorites filters from scores and watch (a82a7a2)

## 1.7.7 (2026-12-21)

### Fixed

- **settings:** give the version logo more room and match the developer card (2175f65)

## 1.7.6 (2026-12-21)

### Fixed

- **api:** remove the failing league table request (672d922)

## 1.7.5 (2026-12-21)

### Added

- **ui:** account moved to the top of settings, animated logo and new player icons (v175-0)
- **watch:** server checks follow the real stream and switch to a working server (v175-1)

### Fixed

- **ui:** steady mobile scrolling, tidier lineups and headers (v175-2)

### Style

- **theme:** graphite is the default theme and the About section has a new look (v175-3)

## 1.7.4 (2026-12-21)

### Fixed

- **ci:** keep Cloudflare git builds green when the build token cannot publish Pages (de88be1)

## 1.7.3 (2026-12-21)

### Fixed

- **docs:** rewrite the README for sports, watch, favorites, two step verification and admin tools (bc35b47)
- **themes:** add more colors and animated themes and lay the picker out in groups (dac241a)
- **layout:** keep page scrollbars at the window edge and tidy the account sections (8b601cb)
- **scores:** take the saved-result star off the match cards (b8aae1e)

## 1.7.2 (2026-12-21)

### Fixed

- **settings:** show the developer's picture straight from GitHub (5cba69e)
- **ui:** mouse wheel and drag scrolling for chip rows and a cleaner admin on phones (6270564)
- **settings:** show version and developer with colons and load the developer from GitHub (dbab2c3)
- **news:** open stories in a portal so the reader no longer hangs on phones (41f262e)
- **account:** show the profile once and write Google in plain white (5d79d4e)

## 1.7.1 (2026-12-20)

### Fixed

- **watch:** check every server's ping and status separately from the stream (36d7417)
- **i18n:** strings for watch, favorites and admin tools (a2a32b3)
- **mobile:** scrolling, compact scores toolbar, auto-hiding tab bar and provider names (18e5714)
- **favorites:** star channels and matches and manage them from settings (38b5913)
- **admin:** json import, delete all, paging, duration and weekdays for channels (66d5966)
- **watch:** rebuild the player with servers, volume meter, zoom, relay and a fast channel list (51a3c3e)
- **scores:** count down to kickoff by the second in sync with the server clock (f4b7205)
- **repo:** stop publishing the arabic topic (523e8ef)
- **sports:** load every sport with a picker and handle games without draws (9bf6b15)
- **layout:** add section dividers and keep the header logo inside its box (d21f67d)
- **news:** open stories full screen on phones and drop the trailing link text (52e402a)
- **account:** make the page scroll, put info first, align buttons and use the Google wordmark (844410e)

## 1.7.0 (2026-12-20)

### Added

- **scores:** collapsible date bar, larger match cards, league crests and a live pulse (4958810)
- **account:** GitHub and Google buttons on the sign in page (3ff6e3e)
- **motion:** page transitions, animated backgrounds and new themes (f46589f)
- **db:** track the sign up method and the last sign in (8b258d7)
- **auth:** sign in and sign up with GitHub and Google (ca18bdc)
- **admin:** users list with sign up method, counts and removal (307984e)

### Fixed

- **server:** create tables and the session secret on first request (de12842)
- **mail:** keep sign up working when the email service fails (f82d53b)

## 1.6.1 (2026-12-20)

### Fixed

- **mail:** keep sign up working when the email service fails (5e508f4)
- **scores:** keep 12-hour times on one line and restore the missing TV and group styles (21a3688)

## 1.6.0 (2026-12-20)

### Added

- **team:** add overview, matches, table, squad and news sections to the team page (5eadc6a)
- **news:** show each story as a full card with its picture, title and complete description instead of opening a link (abb1c43)

### Fixed

- **match:** stop the stats tab from squeezing into columns and redesign the events list (6174568)

## 1.5.1 (2026-12-20)

### Fixed

- **setup:** remove a stray brace in the keys helper that stopped the scripts from loading (d435626)

## 1.5.0 (2026-12-20)

### Added

- **tv:** mark matches that are on TV, filter them, and show the channels with their logos (0993fd9)
- **tables:** show every group of a tournament in its own standings table (952a2d6)
- **region:** pick the content region from the visitor country automatically (192c105)

## 1.4.0 (2026-12-20)

### Added

- **search:** search players, teams and competitions together and link them to their own pages (da21179)
- **news:** tabs for news, buzz, transfers and highlights, and a picture on every story (64bee65)
- **api:** add team pages, league tables, suggestions, transfers, highlights, buzz and the next match of a player (610aba1)

## 1.3.2 (2026-12-20)

### Fixed

- **players:** read player search and profiles from the real data endpoints, with a backup data address (88e31a6)

### Changed

- **mail:** send verification codes without any API key and drop Brevo (de35eac)

## 1.3.1 (2026-12-19)

### Fixed

- **match:** give the match header room under the top bar on desktop (b94523e)

## 1.3.0 (2026-12-19)

### Added

- **news:** show a picture with every story and open the article on tap (437503e)
- **lineups:** draw each lineup on a pitch with player photos and open the full profile on tap (b3a772e)
- **players:** replace the tables tab with player search and full player profiles with photos (924e2b0)
- **media:** serve player photos up to 4K, country flags and safe remote news images (4e3c3e3)

### Fixed

- **effects:** keep the particle count stable when the phone toolbar resizes the page (3e1f751)
- **clock:** real 12-hour time with AM and PM that follows the setting (0b354e2)
- **layout:** keep the bottom bar at the bottom on phones and show the header again (162c5e8)

### Changed

- **scripts:** keep the tooling folder inside src instead of the project root (64dc43b)

## 1.2.1 (2026-12-19)

### Fixed

- **deploy:** publish the site as dspn so the address is dspn.pages.dev (ee39df9)
- **layout:** rounded tables sidebar aligned with the header and a fixed stretched crest (840e124)
- **effects:** smaller, softer snow with a few crisp flakes (6cba797)
- **tables:** retry the league table with simpler requests and read the first filled table (183c0db)

## 1.2.0 (2026-12-19)

### Added

- **effects:** seasonal snow, rain, confetti, leaves and fireflies (503417c)
- **scores:** collapsible date bar, larger match cards, league crests and a live pulse (b13be9e)
- **account:** GitHub and Google buttons on the sign in page (420266c)
- **motion:** page transitions, animated backgrounds and new themes (edf2e4b)
- **db:** track the sign up method and the last sign in (bbda768)
- **auth:** sign in and sign up with GitHub and Google (ff74e71)
- **admin:** users list with sign up method, counts and removal (461ea0d)

### Fixed

- **server:** create tables and the session secret on first request (f023576)
- **layout:** keep the header below the phone notch and shrink the sign in button (f8d9b26)
- **deploy:** build without a database variable and publish as dsp (9c1fcd0)
- **mail:** keep sign up working when the email service fails (e73b7a2)

### Changed

- **scripts:** move the tooling into scripts, add key setup and a doctor, never rewrite history (01ca85c)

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
