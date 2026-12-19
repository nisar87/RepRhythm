# RepRhythm decisions log

Product baseline: `RepRhythm_Requirements_and_Implementation_Plan_v0.2.md` (owner's document).
This log records where the implementation deliberately differs or fills gaps.

| # | Decision | Why |
|---|---|---|
| D-01 | **No Firebase.** Sign-in is a RepRhythm account number (20 digits, 19 random + Damm check digit), stored only as HMAC-SHA256 with a server pepper. Devices hold a long-lived random session token (hashed in D1). | Owner requirement: the number is the only credential. Removes the Firebase dependency entirely (billing stays disabled by construction). |
| D-02 | Cloudflare Worker serves the PWA (static assets) and `/v1` API from one origin; D1 is the system of record. | v0.2 §8. Same origin avoids CORS and auth-domain problems. |
| D-03 | Exercise visuals are generated SVG mannequins from pose data (`packages/mannequin`). No third-party images. | Rights-clean, consistent, tiny, offline-friendly; motion loops by interpolating checked poses. Free Exercise DB images have unclear rights (its README), so only its public-domain JSON text is imported. |
| D-04 | Catalog lives in D1 with review states; a phone-friendly Review tab handles approval; snapshots are exported to `content/` for versioning. | The reviewer works on a phone, not in pull requests. D1 indexed queries keep per-request CPU within Workers Free. |
| D-05 | Claude writes multi-week programs; scheduler, session builder, swaps, shortening, home/gym and progression are deterministic code. | v0.2 §6, AI-01. Routine use makes zero Claude calls. |
| D-06 | Restriction filtering, compatible swaps and "this hurts" (stop/replace) are in M1. Specific medical or exertion thresholds stay pending review; the straining restriction is applied as a hard filter on reviewed demand tags. | Owner instruction. |
| D-07 | Staging data lives in Cloudflare's default location; the production data region is confirmed with the owner before creation. | Owner is in Pakistan; no EU assumption. |
| D-08 | Dev-time Claude calls go through an admin-only, staging-only Worker route because Anthropic keys cannot be stored as cloud-session network secrets. | Keeps the key in Cloudflare Worker secrets only. |

## D-09 — 6-digit account numbers (owner's choice)
The owner chose 6-digit numbers over 20-digit or 6-character letter codes for easier typing. To compensate:
guessable patterns are never issued; numbers are stored as HMAC (`rr-account-v2`); wrong guesses are capped
at 5 per IP and 30 globally per hour; phones already signed in are unaffected by the cap. Known trade-off:
someone guessing on purpose can block new-phone sign-ins for an hour, and with many users a slow guessing
attack could eventually hit an account. Revisit if the pilot grows beyond a small invited group.
