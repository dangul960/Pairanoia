# Pairanoia

## Running the game

Use Node 24 and npm ci. Run npm test, npm run dev, then npm run e2e in another terminal with CHROME set to a Chromium executable. Run node simulate.mjs for the seeded balance study. The GitHub Pages branch serves the root directly. Cloudflare builds main with npm test && npm run build, then npx wrangler deploy. Preview builds disabled. Both https://dangul960.github.io/Pairanoia/ and https://pairanoia.dguller24.workers.dev use the same Worker. Keep the same origin on each phone throughout a game because browser storage is origin-specific.

## Architecture

GitHub Pages serves the static client. The Worker also serves a copy from dist. One SQLite Durable Object per random 35-bit room serializes all mutations and writes a private state snapshot. Assignment and discussion start in one commit. Ballots lock individually. Phase revision and API version 2 reject stale clients. Only a completed result publishes votes and teams. Clients generate two UUIDs for a private bearer key kept in local storage. Anyone with access to that browser profile or scripts on the same origin can access it. Use trusted devices and trusted GitHub Pages projects. QR links contain only the code. Room codes grant admission, so share privately.

Visible clients poll every three seconds. Away after 15 seconds, host succession after 30, logical expiry after six hours without requests. Sleeping phones keep a seat across rounds. Explicit Leave skips future deals until return. Removal is available in the lobby. Timers and voting continue during sleep. A private unsubmitted ballot draft is cached on the same browser, checked against the current deal ID, and cleared on submission or phase change. Host voting controls are in Room during ballot entry. Alarm cleans storage. Limit creates and joins per IP to 30/minute at the edge. Lobbies hold 20 identities including away players. Host can remove them between rounds. A removed user can rejoin with a fresh identity. Fixed matches use 3, 5 or 10 rounds. Easy favors familiar entries, challenging draws adjacent clusters from manually ordered lists, standard uses all entries. Similarity is approximate. Repetition avoidance is best effort.

Cloudflare Free supports server-side coordination, persistent storage through idle eviction, 100k daily Worker requests, 5M daily rows read, 100k daily rows written and 5 GB storage. 12 active phones generate about 14,400 polls/hour plus actions. Storage writes may consume quota sooner. Check usage before extended sessions. Supabase Free can pause after a week of inactivity. No paid plan needed for expected occasional play.
[Pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) · [Lifecycle](https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/) · [Alternative](https://supabase.com/pricing)

## Team sizes and scoring

Each 3 or 4 player round offers an equal-probability hidden draw or a public fixed layout. Random ballots are validated against all feasible layouts so neither errors nor the number of slots leaks the draw. Random custom topics must cover the largest possible draw. Fixed all-solo rounds give away the correct personal pick. Use Random for deduction. With five or more players the usual pairs plus one solo when odd apply.

One delta per player. Wrong, missing or abstaining earns −2. A correct exposed player earns −1. Otherwise score 0 if the partner missed or +2 for mutual recognition or a correct solo. Exposure takes one valid opposing voter below six players, two distinct valid opposing voters from six onward. Count voters independently, including teammates. Only the active roster determines the threshold. Points accumulate over five rounds by default, with ties shared and unlimited play available.

Version 1 rooms retain the original engine for cached clients. New matches use v2 in new rooms. No cross-version writes. Static client and Worker share layouts.mjs. The hidden draw, votes and scores stay in the Worker until results.

## Verification

Run npm test for the engine including exhaustive small fixed-layout ballots. Run npm run e2e and node small.cjs and node tray.cjs against npm run dev for integration and browser tests. The seeded simulation samples full independent random partitions for both assignments and ballots, 10,000 rounds per size. It reports counts of individual point outcomes. This is a mathematical model, not human playtesting.
