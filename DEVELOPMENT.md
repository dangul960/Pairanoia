# Pairanoia

## Running the game

Use Node 24 and npm ci. Run npm test, npm run dev, then npm run e2e in another terminal with CHROME set to a Chromium executable. Run node simulate.mjs for the seeded balance study. The GitHub Pages branch serves the root directly. Cloudflare builds main with npm test && npm run build, then npx wrangler deploy. Preview builds disabled. Both https://dangul960.github.io/Pairanoia/ and https://pairanoia.dguller24.workers.dev use the same Worker. Keep the same origin on each phone throughout a game because browser storage is origin-specific.

## Architecture

GitHub Pages serves the static client. The Worker also serves a copy from dist. One SQLite Durable Object per random 35-bit room serializes all mutations and writes a private state snapshot. Assignment and discussion start in one commit. Ballots lock individually. Phase revision and API version 1 reject stale clients. Only a completed result publishes votes and teams. Clients generate two UUIDs for a private bearer key kept in local storage. Anyone with access to that browser profile or scripts on the same origin can access it. Use trusted devices and trusted GitHub Pages projects. QR links contain only the code. Room codes grant admission, so share privately.

Visible clients poll every three seconds. Away after 15 seconds, host succession after 30, logical expiry after six hours without requests. Alarm cleans storage. Limit creates and joins per IP to 30/minute at the edge. Lobbies hold 20 identities including away players. Host can remove them between rounds. A removed user can rejoin with a fresh identity. Fixed matches use 3, 5 or 10 rounds. Easy favors familiar entries, challenging draws adjacent clusters from manually ordered lists, standard uses all entries. Similarity is approximate. Repetition avoidance is best effort.

Cloudflare Free supports server-side coordination, persistent storage through idle eviction, 100k daily Worker requests, 5M daily rows read, 100k daily rows written and 5 GB storage. 12 active phones generate about 14,400 polls/hour plus actions. Storage writes may consume quota sooner. Check usage before extended sessions. Supabase Free can pause after a week of inactivity. No paid plan needed for expected occasional play.
[Pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) · [Lifecycle](https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/) · [Alternative](https://supabase.com/pricing)

## Verification and balance

Eight automated suites including sizes 3–20 and all 343 three-player and 2,401 four-player ballot patterns per canonical seating, treating missing and abstaining as equivalent and ignoring order within guesses. Local Wrangler integration covers 12 plus a spectator, permissions, concurrency and replay. Five isolated Chromium profiles played a round at 390×844 and desktop sizes. No physical iPhone, human playtest, production quota or external penetration test. Production verified with 12 independent API identities plus a spectator, six distinct team words, rejoin, host checks, ballot locks, simultaneous scoring, stale closure and cleanup. Verified lobby creation and closure through GitHub Pages. Interactive actions preempt background synchronization.

10,000 simulated rounds per size. Uniform random self pick including solo when possible, then random complete grouping. Percentages below count ties as no winner.

|Players|No winner %|Solo win %|
|---|---:|---:|
|3|77.87|14.79|
|4|89.57|0|
|5|78.77|15.32|
|6|91.23|0|
|7|83.21|11.91|
|8|93.22|0|
|9|86.27|9.73|
|10|94.75|0|
|11|88.44|8.19|
|12|95.71|0|

Random self success is 1/N for odd tables and 1/(N−1) for even. A pair needs two correct calls while solo needs one and wins ties. Filling all slots weakly dominates leaving a slot blank for personal win probability, since wrong opposing guesses have no penalty. With 3–4 people a correct self pick determines the entire remaining table. Perfect full ballots then guarantee no winner. Prefer 5+ and test in person before considering an optional small-table variant without exposures. Default rules are unchanged.
