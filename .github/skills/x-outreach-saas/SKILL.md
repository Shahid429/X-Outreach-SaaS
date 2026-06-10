---
name: x-outreach-saas
description: "Use when building the X Outreach SaaS app: a multi-tenant Next.js 15 + TypeScript + Tailwind + Shadcn product that connects user-authorized X accounts, imports leads, queues campaigns, sends DMs through the official X API, and tracks replies and analytics. Includes OAuth 2.0 PKCE, refresh tokens via offline.access, lead resolution, BullMQ jobs, and secure token handling."
metadata:
  version: "1.0"
---

# X Outreach SaaS Skill

## Purpose

This skill defines the build constraints and implementation priorities for the X Outreach SaaS platform.

The app must be multi-tenant, user-authorized, and backend-driven. All X actions happen on behalf of authenticated users, and DM sending must use user-context OAuth with the official X API.

## Product Scope

Build the core SaaS workflow:

1. Register and authenticate users.
2. Connect one or more X accounts through OAuth 2.0 Authorization Code Flow with PKCE.
3. Import leads from CSV, Google Sheets, or manual entry.
4. Resolve X usernames to X user IDs before any campaign send.
5. Create campaigns with message templates.
6. Queue and process DM jobs with BullMQ and Redis.
7. Send DMs through the official X API only.
8. Track delivery, failures, replies, and analytics.

## Hard Constraints

- Never use app-only authentication for DMs.
- Require `dm.write`, `dm.read`, `users.read`, `tweet.read`, and `offline.access` for user-context X access.
- Store and encrypt access tokens and refresh tokens server-side.
- Never expose tokens to the frontend.
- Validate ownership on every tenant-scoped query and mutation.
- Do not send DMs until a lead has a resolved `x_user_id`.
- Treat rate limits as first-class behavior in workers.

## Suggested Architecture

- Frontend: Next.js 15, TypeScript, TailwindCSS, Shadcn UI
- Backend: Next.js API routes
- Auth: Supabase Auth
- Database: PostgreSQL via Supabase
- Queue: BullMQ + Redis
- Storage: Supabase Storage
- X SDK: node-twitter-api-v2 or direct X REST calls where needed
- Deployment: Vercel

## Core Data Model

Use tenant-scoped tables for:

- users
- x_accounts
- leads
- campaigns
- jobs
- messages
- conversations
- admins
- audit_logs

## Build Order

1. Set up project foundation and app shell.
2. Add auth flows and tenant access model.
3. Implement X account connect/disconnect with PKCE.
4. Build lead import and username resolution.
5. Add campaign CRUD and templates.
6. Add queue worker and DM sender.
7. Add delivery and reply tracking.
8. Add analytics and admin surfaces.

## Implementation Notes

- Use server actions or API routes for backend mutations, never client-side token operations.
- Keep the worker separate from the web frontend conceptually, even if the first scaffold is in one repo.
- Retry failed jobs with exponential backoff.
- Record `dm_event_id` and conversation identifiers for traceability.
- Surface clear failure reasons for blocked, disabled, unreachable, and rate-limited messages.

## X API Notes

- OAuth user context is required for DMs.
- Use PKCE with S256.
- Include `offline.access` so refresh tokens can be issued.
- Respect rate-limit headers and back off on 429 responses.
- Check whether a recipient accepts DMs before queueing a send.

## Quality Bar

Prefer production-ready scaffolding over demo code. Favor explicit types, secure defaults, and clear boundaries between UI, auth, data access, and worker logic.

---
name: X
description: Use when building applications that interact with X (formerly Twitter) data. Reach for this skill when agents need to search posts, manage user data, stream real-time content, authenticate requests, handle pagination, manage rate limits, or integrate X's REST API into applications.
metadata:
    mintlify-proj: x
    version: "1.0"
---

# X API Skill Reference

## Product summary

The X API provides programmatic access to X's public conversation through modern REST endpoints. Agents use it to search posts, retrieve user data, manage direct messages, access trends, and stream real-time content. The API uses pay-per-usage pricing with no subscriptions. Key endpoints live at `https://api.x.com/2/`. Authentication uses Bearer tokens (app-only) or OAuth 1.0a/2.0 (user context). Official SDKs exist for Python (`xdk`) and TypeScript (`@xdevplatform/xdk`). See the [X API introduction](/x-api/introduction) for the primary docs.

---

## When to use

Reach for this skill when:

- **Searching posts**: Find posts by keyword, hashtag, user, date range, or engagement metrics (recent 7 days or full archive)
- **User lookups**: Retrieve user profiles, followers, following lists, or user metrics
- **Managing content**: Create, delete, or edit posts; manage bookmarks, likes, reposts
- **Streaming data**: Set up real-time filtered streams to receive posts matching rules as they're published
- **Direct messages**: Send, retrieve, or manage private conversations
- **Lists and spaces**: Create/manage curated lists or access live audio spaces
- **Authentication**: Implement OAuth flows or manage Bearer tokens for API requests
- **Pagination**: Navigate large result sets using pagination tokens
- **Rate limiting**: Monitor and handle API rate limits across endpoints
- **Error handling**: Troubleshoot 4xx/5xx responses and implement retry logic

---

## Quick reference

### Authentication methods

| Method | Use case | Token type |
|:-------|:---------|:-----------|
| **Bearer Token (App-only)** | Public data, no user context needed | `Authorization: Bearer $TOKEN` |
| **OAuth 1.0a** | User-context actions (post on behalf of user) | Signature-based with API key/secret |
| **OAuth 2.0 Authorization Code** | User login flows, delegated access | User-context with refresh tokens |
| **Basic Auth** | Enterprise APIs only | Base64-encoded credentials |

Get Bearer Token from [Developer Console](https://console.x.com) under your app's Keys and Tokens section.

### Core endpoints

| Resource | Endpoint | Method | Purpose |
|:---------|:---------|:-------|:--------|
| **Posts** | `/2/tweets/search/recent` | GET | Search last 7 days |
| **Posts** | `/2/tweets/search/all` | GET | Full-archive search (paid) |
| **Posts** | `/2/tweets/{id}` | GET | Lookup single post |
| **Posts** | `/2/tweets` | POST | Create post |
| **Users** | `/2/users/by/username/{username}` | GET | Lookup user by username |
| **Users** | `/2/users/{id}` | GET | Lookup user by ID |
| **Stream** | `/2/tweets/search/stream/rules` | POST/GET/DELETE | Manage filtered stream rules |
| **Stream** | `/2/tweets/search/stream` | GET | Connect to filtered stream |
| **DMs** | `/2/dm_events` | GET/POST | Manage direct messages |

### Field and expansion parameters

```bash
# Request additional fields
?tweet.fields=created_at,public_metrics,lang
?user.fields=description,public_metrics,verified

# Include related objects
?expansions=author_id,attachments.media_keys
?expansions=referenced_tweets.id,in_reply_to_user_id
```

Common fields: `created_at`, `public_metrics`, `author_id`, `conversation_id`, `lang`, `possibly_sensitive`

### Rate limit headers

Every response includes:
```
x-rate-limit-limit: 900
x-rate-limit-remaining: 847
x-rate-limit-reset: 1705420800
```

Check `x-rate-limit-remaining` before making requests. When you hit 429, wait until `x-rate-limit-reset` (Unix timestamp).

### Pagination

```bash
# First request
?max_results=100

# Subsequent requests
?max_results=100&pagination_token=abc123xyz
```

Response includes `meta.next_token` for next page. Continue until `next_token` is absent.

---

## Decision guidance

### When to use search vs. stream

| Scenario | Use search | Use stream |
|:---------|:-----------|:-----------|
| Need historical data | ✓ Full-archive search | ✗ |
| Need real-time updates | ✗ | ✓ Filtered stream |
| One-time lookup | ✓ | ✗ |
| Continuous monitoring | ✗ | ✓ |
| Last 7 days only | ✓ Recent search | ✓ |
| Specific keywords/rules | ✓ Query operators | ✓ Stream rules |

### When to use fields vs. expansions

| Need | Use fields | Use expansions |
|:-----|:-----------|:---------------|
| More data on primary object | ✓ `tweet.fields=...` | ✗ |
| Related object (author, media) | ✗ | ✓ `expansions=author_id` |
| Reduce API calls | ✗ | ✓ Get author + post in one call |
| Specific subfields only | ✗ (get all or none) | ✗ |

### When to use Bearer Token vs. OAuth

| Scenario | Bearer Token | OAuth 1.0a | OAuth 2.0 |
|:---------|:-------------|:-----------|:----------|
| Public data only | ✓ | ✓ | ✓ |
| Post on user's behalf | ✗ | ✓ | ✓ |
| User login flow | ✗ | ✗ | ✓ |
| Simplicity | ✓ | ✗ | ~ |
| Legacy integrations | ✗ | ✓ | ✗ |

---

## Workflow

### Typical task: Search posts and retrieve author details

1. **Construct the query**
   - Use operators: `(keyword OR #hashtag) lang:en -is:retweet`
   - Test query syntax in [API reference](/x-api/posts/search/integrate/operators)

2. **Make the search request**
   ```bash
   curl "https://api.x.com/2/tweets/search/recent?query=YOUR_QUERY&max_results=100&expansions=author_id&user.fields=username,public_metrics" \
     -H "Authorization: Bearer $BEARER_TOKEN"
   ```

3. **Parse the response**
   - Primary posts in `data` array
   - Authors in `includes.users` array
   - Link via `author_id` field

4. **Handle pagination**
   - Check `meta.next_token` in response
   - If present, make next request with `pagination_token=<token>`
   - Continue until no `next_token`

5. **Check rate limits**
   - Read `x-rate-limit-remaining` header
   - If approaching 0, wait until `x-rate-limit-reset` before next request

6. **Verify results**
   - Confirm `data` array is not empty
   - Check for `errors` array (partial failures)
   - Validate expected fields are present

### Typical task: Stream real-time posts

1. **Add filtering rules**
   ```bash
   curl -X POST "https://api.x.com/2/tweets/search/stream/rules" \
     -H "Authorization: Bearer $TOKEN" \
     -H "Content-Type: application/json" \
     -d '{"add": [{"value": "from:xdevelopers"}]}'
   ```

2. **Connect to stream**
   ```bash
   curl "https://api.x.com/2/tweets/search/stream" \
     -H "Authorization: Bearer $TOKEN"
   ```

3. **Handle streaming data**
   - Connection stays open; posts arrive as JSON lines
   - Implement reconnection logic with exponential backoff
   - Parse each line as separate JSON object

4. **Monitor connection health**
   - Implement heartbeat/timeout detection
   - Reconnect if no data for 90+ seconds
   - Check for `disconnect` messages

---

## Common gotchas

- **Missing Bearer Token**: Ensure token is copied exactly from Developer Console. Regenerating tokens invalidates old ones immediately.

- **Field vs. expansion confusion**: Fields add data to the primary object; expansions include related objects. You need both to get author details on a post.

- **Pagination token expiration**: Tokens may expire after extended periods. If pagination fails, restart from the beginning.

- **Rate limit surprises**: Different endpoints have different limits. Check the [rate limits table](/x-api/fundamentals/rate-limits) for your specific endpoint. 429 errors require waiting until `x-rate-limit-reset`.

- **Protected accounts**: Posts from protected accounts only return if you're authorized. Use user-context OAuth to access private data.

- **Query syntax errors**: Search queries are strict. Use quotes for phrases: `"machine learning"` not `machine learning`. Test in the API reference first.

- **Stream rule limits**: Filtered stream allows up to 1,000 rules. Deleting old rules before adding new ones is necessary.

- **Partial failures in batch requests**: When looking up multiple posts/users, some may fail (404) while others succeed. Check the `errors` array even in 200 responses.

- **Streaming connection buffering**: If your client doesn't consume data fast enough, the connection disconnects. Implement async processing.

- **Owned reads pricing**: Requests for your own data (your posts, bookmarks, followers) cost $0.001 per resource—much cheaper than standard reads.

---

## Verification checklist

Before submitting work with X API integration:

- [ ] Authentication method matches use case (Bearer for public, OAuth for user context)
- [ ] Bearer Token is current and not regenerated elsewhere
- [ ] Query syntax is valid (test in API reference if using search)
- [ ] Field parameters are spelled correctly (`tweet.fields`, not `tweets.fields`)
- [ ] Expansions are requested for related objects (e.g., `author_id` for post author)
- [ ] Pagination logic handles `next_token` correctly and stops when absent
- [ ] Rate limit headers are checked before making requests
- [ ] Error responses are handled (check for `errors` array and HTTP status codes)
- [ ] Retry logic uses exponential backoff for 429 and 5xx errors
- [ ] Stream connections implement reconnection with backoff
- [ ] Response parsing handles both `data` and `includes` sections
- [ ] No credentials are logged or exposed in error messages

---

## Resources

- **[llms.txt](/llms.txt)** — Comprehensive page-by-page navigation of all X API documentation
- **[X API Introduction](/x-api/introduction)** — Overview of endpoints, pricing, and key features
- **[Make Your First Request](/make-your-first-request)** — Step-by-step quickstart with cURL examples
- **[Authentication Overview](/fundamentals/authentication/overview)** — All authentication methods and when to use each

---

> For additional documentation and navigation, see: https://docs.x.com/llms.txt