# Security review: Sentinel Swarm

Checked against the five vibe-code mistakes (2026-12-12).

| Mistake | Status |
|---|---|
| Secrets in frontend code | The client ships only the public Supabase publishable key. Room "secrets" are synthetic strings generated per round on the server. |
| Data access without rules | `ss_rounds` and `ss_progress` are read-only to signed-in users by RLS. `ss_secrets` and `ss_calls` have RLS on and no policy, so only the service role reads them. All writes go through the `ss-api` edge function. The lobby realtime channel is restricted to the topic `swarm:lobby`. |
| Unlimited uploads | No uploads. Payload Lab is simulated text. |
| Paid features unchecked on server | No paid features. |
| Uncapped AI endpoints | No AI provider is called. `ss-api` requires a signed-in user, caps bodies at 4 KB and allows 120 calls per user per minute. |

Known limits (honest list):
- Anonymous sign-in is how players get an identity, so a determined person can mint many identities. The per-user rate limit does not stop that. A per-IP limit would need a gateway.
- Rank assignment is count-then-update, not a single atomic statement. Two simultaneous finishers could both read the same rank. The winner column is still written with `is null`, so only one winner is recorded.
- Exploit evidence for four of the five rooms depends on sandbox apps that are not built yet (see README status).
- Realtime lobby channel is private, but any signed-in player can broadcast to it. Movement is cosmetic and never trusted for scoring.

## Warden self-scan
`node /home/claude/warden/bin/warden.js .` reports one finding: `src/core/rooms.ts` contains `localStorage.getItem('isPro')`. That is the deliberately vulnerable Phantom Premium sample, stored as a string. It is expected, not a real flaw.

## Discord bot (added)
`api/discord.ts` verifies the Ed25519 signature on the raw body before doing anything (same pattern as Warden Connect, tested with generated keys), allows only the two known commands and five known room names, and suppresses all mentions in replies. It holds no service key: it signs in as an anonymous Supabase user and calls the same rate-limited `ss-api` as players. Tradeoff: a cold start mints a new anonymous user, so heavy use creates many anonymous users. The 120 calls per minute limit is per user, so it does not stop one person using many.

## Assets and licences
Body: MakeHuman base (CC0). Motion: Carnegie Mellon University Motion Capture Database (mocap.cs.cmu.edu), free for all uses; clips derive from subjects 16 and 02. Textures are generated procedurally by `tools/blender/gen_tex.py`. No third-party character art is bundled. The "Jason" look follows a user-supplied reference sheet.
