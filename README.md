# Sentinel Swarm

Browser-based multiplayer 3D security training. Walk a hub, enter a room, find the planted vulnerability in a synthetic app, prove it, and submit a one-line fix. The server decides who wins.

## Status (honest)
| Piece | State |
|---|---|
| Core rooms, sandbox probes, validators, scoring | Done, 45 tests (`npm test`) |
| Server (Supabase schema + `ss-api` edge function) | Deployed. All five rooms completed end to end on the live site (probe, exploit, fix, score) |
| 3D hub (Three.js + Rapier, Blender props, Jason character with CMU mocap walk/run/jump, lobby presence, leaderboard) | Live. Movement, sprint and jump checked in Chrome. Two-player sync not tested |
| Spatial audio (WebAudio, HRTF panning, UI cues, `M` mutes) | Written, builds, not listened to |
| Discord bot (`api/discord.ts`, `/swarm start`, `/swarm results`) | Code and signature/routing tests only. Not registered with Discord or deployed with `DISCORD_PUBLIC_KEY` |
| Character quality | Free CC0 MakeHuman base, clothing and accessories built in Blender with procedural palm/tank/cargo textures. No sculpt, no hair cards, no face rig, no finger rig, no LODs. Not photoreal. Tattoo is vertex-colour speckle, not a design |
| Animation | Real CMU mocap (BVH) retargeted by `tools/blender/retarget.py`: walk, run, jump, idle. No crouch/turn/sprint clips. Run clip travels 2.8 m/s, so sprint plays it faster (cadence scaled, small residual slide). Mocap: CMU Graphics Lab, free for any use, credit given |
| Graphics presets | `?q=low|medium|high|ultra` change pixel ratio and shadows only |

## Run
`npm i && npm run dev`. Tests: `npm test`. Blender assets: `tools/blender/` (needs the MakeHuman CC0 pipeline from the Quorum repo's `tools/character`). Rebuild the edge function bundle: `node tools/build-edge.mjs`.

## Adding a room
Add an entry in `src/core/rooms.ts` (vulnerable file, exploit expectation, fix requirements), map it to one of Warden's checks in `src/core/checks.ts`, add cases to `test/core.test.ts`, rebuild the edge bundle and redeploy.

## Security model
See `SECURITY_REVIEW.md`. Clients never write scores; `ss-api` validates and writes. Per-round salts live in `ss_secrets`, readable only by the service role. All challenge data is synthetic.
