# Nudge

A mobile-friendly React web app with a Node.js API, SQLite and server-sent updates. It starts in a local preview on 127.0.0.1. No cloud database or external tracking is needed.

## Run locally

Use Node 24 or newer. Run `npm ci` on a fresh checkout, then `npm run dev`. Open [Nudge](http://127.0.0.1:5173/). The dev command watches frontend sources. Restart it after changing the server.

- A new browser opens in an isolated guest session with fictional cards, two incoming nudges and two sample friends. Sample people cannot reply. Accept a request to open chat.
- Select **Sign up or log in** in the sidebar or below the grid to leave the guest session. Leaving removes the temporary guest account. A fresh browser can use [the welcome link](http://127.0.0.1:5173/?signup). Preview OTPs appear on screen. Use invented emails and the sample photo. Anyone with access to this local preview can sign in as a test email.
- Open a profile from its photo, username or incoming request. Tap the profile photo to enlarge it. Only people with a current discovery card or an incoming request can fetch that non-friend's bio. The server keeps real names and life posts restricted to accepted friends. Use **My profile** to update your bio or preview your card.
- In **Friends**, select **Add story** to share text or a photo for 24 hours. Only active stories from you and current friends appear in the row. Stories are separate from life posts. Open your story to delete it early. The preview includes one sample story when the stories table is first created.
- To test two-way chat, use two browser profiles, create different test accounts and enable visibility on both nearby devices or windows. Refresh Nearby on one side. Registered preview users appear before sample cards in a fresh batch. The guest is isolated. Real geolocation permission is required even in preview.
- `npm test` runs the integration, component render and verifier contract tests. The suite uses in-memory data and test doubles for verification. `npm run build` creates the browser bundle and `npm start` serves a built copy.
- To use a different port in PowerShell, set `$env:PORT=5174` before starting. Leave the demo bound to loopback. Do not deploy the preview.

## Defaults and behavior

The first five results form a stable batch. A manual refresh replaces it. The default limit is ten refreshes daily with a 30-second cooldown. Requesting is limited to ten per day. Daily counters reset at midnight in India. Seen pairs are excluded for 24 hours. The empty-state count represents eligible members currently active, since storing historical area activity could reveal location history.

The device rounds coordinates to 0.0005 degrees. The server retains only the latest rounded cell and expiry in memory. A straight-line 250 m cutoff on the rounded points is approximate. Every card uses the same distance band, including closer matches. Large position jumps within a session pause visibility. Browsers can supply inaccurate or forged positions. This check cannot prove that GPS is genuine. Restarting the server clears visibility. Nearby alerts require an open app and active visibility. There is no background push service.

A request creates one permanent pair record while both accounts exist. Declining, blocking or unfriending closes it. Unblocking removes the explicit block but cannot create a second request. Reports also block the reported account. Three different reporting accounts trigger suspension. This is a prototype threshold. Add moderation review, abuse checks and appeals before a public launch. The word filter is deliberately limited and only blurs flagged introductions.

## Live integrations

Copy `.env.example` to `.env` and configure the documented variables before choosing `NUDGE_MODE=live`. Live mode requires HTTPS through a reverse proxy with server-sent events enabled, an SMTP transport, a privacy contact, a trusted face-verification service, a 32-byte random base64 encryption key and a calibrated matching threshold. Keep secrets outside source control. Demo and live databases are separate. The service must be a single process. Reverse proxies need appropriate rate limiting per client because the built-in email limit sees the connecting IP.

The verifier is an adapter contract, not a bundled biometric model. It receives a server-side HTTPS POST with a bearer token and JSON fields `photo` (base64 WebP), `clip` (video data URL), and `challenge` (nonce and left or right motion). It must verify the challenge, liveness including replay resistance, one unobscured face, age and photo match. Use a provider with documented deletion and no retention of raw video. A successful response must include the following fields.

```json
{
  "age": 24,
  "liveness": true,
  "match": true,
  "clearSingleFace": true,
  "noSunglasses": true,
  "embedding": []
}
```

Replace the empty array with a unit-normalized vector of 32–4096 numbers. Empty vectors, missing checks, a low age estimate and connection failures are rejected. Provider outputs and demographic performance require independent testing before launch. A production liveness vendor might require its own signed capture SDK and adapter.

The chosen profile photo is retained. Live verification clips are not written to the app database. The server uses AES-256-GCM to protect face embeddings. Matching scans existing accounts, so this approach is intended for small deployments. Keep the key backed up securely. Account IDs identify blocks. Email uniqueness and face deduplication prevent extra active accounts. Deleting an account removes all associated records, including its embedding and blocks. That means a deleted identity cannot be reliably recognized if it registers again.

## Before launch

The consent and privacy screens are drafts. Get an India-specific legal review of the notice, languages, retention, processor agreements, withdrawal, rights requests, grievance and appeals process. See the [DPDP Act](https://www.indiacode.nic.in/bitstream/123456789/22037/1/a2023-22.pdf) and [DPDP Rules](https://upload.indiacode.nic.in/showfile?actid=AC_CEN_45_0_00003_2023-22_1763464807080&filename=dpdprules2025.pdf&type=rule). No legal compliance certification is implied.

Keep the database away from personal cloud sync folders in any real deployment. Do not use real information for this desktop preview. Configure disk and backup encryption and deletion, moderation operations, rate limits, independent security and anti-spoofing tests, and a real-device browser and accessibility review. The app has no native Android or iOS package.
