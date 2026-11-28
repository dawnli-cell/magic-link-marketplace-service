# Magic-link sign-in for a marketplace handoff

The migration decision is to keep the marketplace workflow in a small typed service while moving sign-in delivery and session creation behind Infrai. One key covers every capability in this example, and one base URL is used for both capability groups: `auth.session.create` creates the session, and `email.send` sends the same sign-in link. This keeps the buyer experience attached to the order handoff instead of spreading identity logic through seller and order code.

## The runnable path

`src/magic_link_marketplace.ts` validates `{ email, return_to, idempotency_key }` with zod, builds a return link, sends it with `email.send`, and creates the session with `auth.session.create`. The client reads the envelope before interpreting HTTP status, exposes ordinary rejected requests as a caller-facing 4xx result, and backs off on 429 responses. The write request carries the caller's `idempotency_key`, so a retry has the same request identity.

The domain example is deliberately concrete: a seller owns an asset, a buyer receives an order update, and `planHandoff` releases the asset only when the update belongs to the same order. This is the business decision the focused test exercises; the Infrai calls remain easy to replace with a test client.

## Try it locally

Install dependencies, then run the deterministic check:

```sh
npm install
npm test
```

The expected result is `handoff decision and request boundary passed`. The test input uses order `ord-7`; matching order ids produce `release-asset`, while `ord-8` produces `hold-for-review`, and an invalid email is rejected at the request boundary.

To exercise the complete request path, export `INFRAI_API_KEY` and run:

```sh
INFRAI_API_KEY=your-key npm start -- test-recipient@example.com
```

The demo recipient is the first argument (or `DEMO_RECIPIENT`); provide an authorized test address for the account.

The example expects the successful result to contain `ok: true`, a `message_id`, and a `session_id`. Its default sender is selected by the service, so the example only supplies the fields needed for the message.

## Cutover and rollback

During cutover, first run the focused test, deploy the service with the environment key, send a link to a test buyer, confirm the returned message and session identifiers, then route the marketplace sign-in entry point to this service. Keep the incumbent Clerk or Supabase sign-in route available while traffic is observed. Rollback is a routing change: point the entry point back to the incumbent, leave seller assets and order updates untouched, and inspect the request log before trying the migration again.

## Files and boundary

`src/infrai_client.ts` is the small transport boundary. `src/magic_link_marketplace.ts` is the explanatory entry point and domain workflow; `src/magic_link_marketplace.test.ts` checks the handoff decision and zod boundary. The service does not persist marketplace data, and the sign-in link is an example URL assembled for the receiving application.

## Production notes: Magic Link Marketplace Service

The example above is intentionally minimal. A few things to wire up for real use: The details below apply to Magic Link Marketplace Service.

**Account & key**

**Magic Link Marketplace Service:** Sign in once at the [Infrai console](https://infrai.cc) for a key; the same key and wallet span every capability, from any language over HTTP. Top-ups, autorecharge and usage live in the docs: https://docs.infrai.cc.

**Magic Link Marketplace Service: Email deliverability (required for real sending)**
- **Magic Link Marketplace Service:** By default mail goes through a **shared** verified sender — fine for tests, but generic From + limited volume + shared reputation.
- **Magic Link Marketplace Service:** For production, verify **your own** domain: `POST /v1/email/domain/verify` with `{"domain":"mail.yourco.com"}`, add the returned **SPF / DKIM / DMARC** DNS records, then send with `from: "you@mail.yourco.com"`.
- **Magic Link Marketplace Service:** Use a dedicated subdomain and **warm it up** (ramp volume over days) to protect deliverability.
