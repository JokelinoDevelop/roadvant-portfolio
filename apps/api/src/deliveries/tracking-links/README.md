# Public tracking links

A broker shares a delivery's live status with a shipper or receiver through an unguessable link; no login is needed to view it.

## Rules

- **Token:** an HMAC-SHA-256 of the link's id under a server secret (`deriveTrackingLinkToken`), base64url (43 characters). Only its SHA-256 hash is stored (`delivery_tracking_links.token_hash`, unique), so the database never holds a working link, while the server can work the URL (`WEB_APP_URL/t/<token>`) out again: the create call returns it and so does the list, for the dispatcher to copy later. Links made earlier with a random token still work but list with `url: null`.
- **Several links per delivery**, one per recipient, each with an optional label, revocable on its own. Revoking is one `UPDATE` and takes effect on the next request.
- **Expiry is derived, not stored:** a link works while its delivery is open and for 7 days after it is completed or cancelled (`TRACKING_LINK_RETENTION_AFTER_TERMINAL_MS`). Creating a link after that window is a 409.
- **One 404 for everything:** malformed, unknown, revoked and expired tokens return the identical response.
- **Emailing:** the mail is sent synchronously after the link is committed (never through the queue, so the token is not stored in Redis); a failure is reported as `emailStatus: "failed"` and the link remains.
- **Activity:** `tracking_link` events for created, emailed and revoked.

## Public response (`GET /public/tracking/:token`)

Allow-list only, built field by field in `public-tracking.mapper.ts` and enforced by a strict response schema: organization name, the customer's own reference, status, stops (type, city, region, time zone, appointment window, arrived/departed), the latest position and its age while the delivery is active, a route line, `etaAt` (an active load's live estimate for its next stop, else the time the customer was last told while it is still ahead) and `contact` (the phone and email the organization chose to show its customers in its settings; a blank one is null).

- **No street address or location name** for any stop. The link carries no notion of "the recipient's own stop", so the safest option is to show city and region only.
- **All coordinates rounded to 2 decimals (about 1 km)**, including the route line through the stops.
- Never driver identity, anyone's contact data but the organization's chosen public contact, notes, rates, instructions, load number or internal ids.
- `Cache-Control: no-store`, `X-Robots-Tag: noindex`; throttled to 30 requests per minute per client address. The request path (token) is redacted from access logs.
- Views are counted at most once per 5 minutes per link (`lastViewedAt`/`viewCount` update with a guarded single statement, no transaction or lock).

## Broker endpoints

`POST|GET /deliveries/:deliveryId/tracking-links`, `DELETE /deliveries/:deliveryId/tracking-links/:linkId`. All require `delivery:update` in the active organization and are scoped to it.
