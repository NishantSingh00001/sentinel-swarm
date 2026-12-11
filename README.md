# Sentinel Swarm

Browser-based multiplayer 3D security training. Walk a hub, enter a room, find the planted vulnerability in a synthetic app, prove it, and submit a one-line fix. The server decides who wins.

## Status (honest)
| Piece | State |
|---|---|
| Core rooms, sandbox probes, validators, scoring | Done, 45 tests (`npm test`) |
| Server (Supabase schema + `ss-api` edge function) | Deployed. Ghost Vault verified live end to end. Other four rooms verified by unit tests only, not clicked through in a browser |
| 3D hub (Three.js + Rapier, Blender props, Blender operator character, lobby presence, leaderboard) | Live. Walk cycle and physics checked in Chrome. Two-player sync not tested |
| Spatial audio (WebAudio, HRTF panning, UI cues, `M` mutes) | Written, builds, not listened to |
| Discord bot (`api/discord.ts`, `/swarm start`, `/swarm results`) | Code and signature/routing tests only. Not registered with Discord or deployed with `DISCORD_PUBLIC_KEY` |
| Character quality | Free CC0 MakeHuman base, clothing built in Blender, no textures, no finger rig, no LODs. Not photoreal |
| Graphics presets | `?q=low|medium|high|ultra` change pixel ratio and shadows only |

## Run
`npm i && npm run dev`. Tests: `npm test`. Blender assets: `tools/blender/` (needs the MakeHuman CC0 pipeline from the Quorum repo's `tools/character`). Rebuild the edge function bundle: `node tools/build-edge.mjs`.

## Adding a room
Add an entry in `src/core/rooms.ts` (vulnerable file, exploit expectation, fix requirements), map it to one of Warden's checks in `src/core/checks.ts`, add cases to `test/core.test.ts`, rebuild the edge bundle and redeploy.

## Security model
See `SECURITY_REVIEW.md`. Clients never write scores; `ss-api` validates and writes. Per-round salts live in `ss_secrets`, readable only by the service role. All challenge data is synthetic.
