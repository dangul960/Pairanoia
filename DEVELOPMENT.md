# Pairanoia v3

New rooms use rounds.mjs and deck.mjs. The Worker routes existing v1 and v2 sessions to their original engines. Refresh and start a new room for v3. Match settings lock after round one begins scoring. Cancelling an unscored first round returns to setup.

## Play

Each topic contains 24 distinct entries. Everyone sees the same random 16. Every team gets a different word from the board. Hint aloud, pick your partner or solo, then assign every remaining player to a team with its own board word. You must submit a complete ballot or leave. A disconnected player keeps their seat. An explicit departure releases the voting requirement and keeps that player's original team in the deal. The host can cancel an abandoned round without awarding points.

Both correct earns 2 each. A correct solo earns 2. One correct partner earns 1 and the other earns 0. Only a correct personal pick can expose an opposing team. One or two distinct outsiders, as configured, must identify the exact membership and word. Exposed teams score zero. Exposure does not invalidate the team's correct ballots. With three players and the default two-vote threshold, pairs have only one possible outsider. Select one vote to make pairs vulnerable. In fixed matches the second-to-last round defaults to 1.5× and the final round to 2×. The host may enter other positive multipliers with up to two decimal places before the match. Matches already under way keep their original values. Fixed matches rank players dealt into every round. Ties on points go to the player who helped expose more teams; players level on both share the win. The host can reroll the topic from Room at any time during a round, which redeals words to the same teams and clears that round's votes.

## Tests

Run npm test for current ballot and scoring checks and legacy engine regression tests. Run npm run dev on port 8787, then npm run e2e for the current browser tests with Chromium. CHROME overrides the executable. Run node load.mjs for a 20-seat Worker test with duplicate submissions. Allow a minute between large integration runs because create and join share a 30 per minute IP limit.

The older balance, simulate, small, integration, tray and e2e scripts describe the previous rules. Their win-rate estimates do not apply to v3.
