# HypeCraft Labs modernization plan

Last updated 2026-12-27. X platform facts below were read from docs.x.com on that date.

## Direction

HypeCraft Labs sends X direct message campaigns to people who agreed to hear from you. The shared password gate and X sign-in stay as they are.

## What changed at X, and what it means here

| Change | Effect on this app |
|---|---|
| **Encrypted X Chat.** From 2027-01-01 00:00 UTC, 1:1 chats where both accounts have X Chat keys upgrade to encrypted X Chat. Legacy DM endpoints are not being turned off, but they don't carry new messages in upgraded chats. | Phase 2 sends encrypted messages to people who have X Chat. X's docs don't say what a legacy send to an upgraded chat returns, so leads imported before X Chat was turned on should be imported again. |
| **Consent rules.** The developer policy requires explicit consent before automated DMs, immediate opt-out, and no bulk or spammy sending. | Cold outreach puts the X app and every connected account at risk. Phase 1 adds the opt-in confirmation and do-not-contact list. |
| **Pay-per-use pricing.** About $0.010 per username lookup and $0.015 per DM. | The campaign form shows an estimate. Running out of credits pauses the campaign. |
| **DM limits.** 15 per 15 minutes and 1,440 per 24 hours, per account. The app as a whole also has a 1,440 per 24 hours limit. | 100 leads take at least 90 minutes. Campaigns wait for the next window. |
| **Clearer errors (Oct and Dec 2026).** Typed refusal reasons, `missing_scopes`, `credits-depleted`, `retry-after`. | Used by `src/lib/x/errors.ts`. |
| **X Activity API.** `chat.received` and `dm.received` events by webhook. | Makes reply tracking and automatic opt-out possible. Phase 3. |

## Phase 1: brand, interface, safe sending (done)

- Name, logo, icons and share image from the supplied artwork (`public/brand/`, `src/app/icon.png`).
- New interface on every screen, usable on a phone, with a setup checklist on Home.
- Campaign controls on the detail page as well as the list.
- Message preview, CSV upload, lead count, sending time and cost estimate in the campaign form.
- Opt-in confirmation required to create a campaign, enforced by the API and recorded in the activity log.
- Do-not-contact list in Settings, checked right before every send.
- Rate limits reschedule the campaign instead of hanging it. Missing credits or revoked access pause it with the reason.

## Phase 2: encrypted X Chat (built, not yet tried against the real X)

Done:

- Each lead's `receives_your_chat` answer is saved at import, asked as the campaign's own sender.
- Messages go by X Chat or legacy DM, and switch channel when X says the other one is needed.
- Accounts that need reconnecting are marked on the X accounts page.
- A setup command for the app owner's keys.

Left to do, in this order: the setup steps in the [README](../README.md#encrypted-x-chat), ending with a test between two accounts you own.

Limits to know first: message requests to strangers through the Chat API are for Enterprise apps, and people without X Chat keys can't receive encrypted messages.

## Phase 3: replies and opt-outs

- Receive replies through X Activity API webhooks.
- Add people who reply "stop" to the do-not-contact list automatically.
- Show reply rate next to delivery rate. Reply tracking was removed earlier because it never worked; this would be a new build.

## Phase 4: reliability

- Tests for tenant isolation, the send engine and campaign lifecycle. There are none today.
- A durable queue for sending, instead of running inside one serverless request.
- Count campaign totals in SQL. The campaigns list and 30-day chart fetch rows, and Supabase caps that at 1,000 by default, so totals drop off past it.
- Import leads in the background, which removes the 200-row limit.
- Prune `rate_limit_hits` and `activity_log`.
- Upgrade to Next.js 16 and move off the deprecated `next lint`.

## Needed from the owner

- Check credits, spending limit, DM access and the approved use case in the X Developer Console.
- Production domain, plus terms, privacy and support links.
