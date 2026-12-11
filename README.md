# Sentinel Swarm

Browser-based multiplayer 3D security training. Walk a hub, enter a room, find the planted vulnerability in a synthetic app, prove it, and submit a one-line fix. The server decides who wins.

## Status (honest)
| Piece | State |
|---|---|
| Core rooms, validators, scoring | Done, 37 tests (`npm test`) |
| Server (Supabase schema + `ss-api` edge function, deployed) | Done, not yet exercised from a browser |
| 3D hub (Three.js + Rapier, capsule avatar, 5 doors, lobby presence, leaderboard) | Written, builds, never viewed or played |
| Ghost Vault terminal | Wired end to end in code, untested live |
| Other four rooms | Validators and tests done; exploit evidence needs sandbox apps (not built) |
| Blender assets and realistic character | Not started. Hub is primitive blockout |
| Discord bot | Not started |
| Spatial audio, graphics presets | Presets (`?q=low|medium|high|ultra`) only |

## Run
`npm i && npm run dev`. Tests: `npm test`. Rebuild the edge function bundle: `node tools/build-edge.mjs`.

## Adding a room
Add an entry in `src/core/rooms.ts` (vulnerable file, exploit expectation, fix requirements), map it to one of Warden's checks in `src/core/checks.ts`, add cases to `test/core.test.ts`, rebuild the edge bundle and redeploy.

## Security model
See `SECURITY_REVIEW.md`. Clients never write scores; `ss-api` validates and writes. Per-round salts live in `ss_secrets`, readable only by the service role. All challenge data is synthetic.
