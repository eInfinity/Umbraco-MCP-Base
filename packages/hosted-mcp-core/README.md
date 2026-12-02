# Hosted MCP core (first extraction slice)

This private workspace package contains the shared consent renderer, browser-bound
flow cookies, resource/audience checks, path-prefix parsing, and tenant client
bindings. It uses standard Web APIs and can run in Node without Wrangler,
Cloudflare bindings or ambient Workers types. `@umbraco-cms/mcp-hosted` remains
the Cloudflare compatibility facade: its root, `/cloud`, and `/testing` exports,
Worker bindings and deployment modes are unchanged. Existing Cloudflare code
uses the core implementations through the facade's original module paths.
Build the SDK, then the core, then the hosted package.

The `OAuthProviderHelpers` contract describes the operations already consumed
by Cloudflare authorization handlers. The OAuth engine must enforce PKCE,
registered redirects, scopes, grant expiry, resource/audience validation and
revocation of every token derived from a grant. Its persistence is **separate**
from the CMS credential store. `ClientBindingStorage` describes the tenant DCR
binding indexes used by the shared routing policy; readers check both indexes
and fail closed on partial writes. The in-memory adapter under `test/` is process-local
test infrastructure, **not** a durable or secure production backend.

## Remaining boundaries for Node/Azure

The authorize/callback/refresh orchestration, CMS token storage, multi-site
picker, request/session isolation, MCP transport and Worker routing remain in
`mcp-hosted`. They have not been independently implemented or claimed as
portable. A future adapter must inject an OAuth engine, durable CMS credential
store, MCP session transport and scoped background-task/telemetry hooks into
the shared implementation before those modules can move. It must preserve both
the shared picker and URL-routed modes, and bind MCP session IDs to the login
and site, not just the tenant.

In particular, today's Cloudflare OAuth state uses KV read-then-delete;
KV does **not** guarantee atomic consumption across isolates. The CMS refresh
path also uses a bounded retry and a re-read before deleting a rejected token,
but KV offers no compare-and-delete or atomic refresh rotation. A new backend
must specify atomic take-if-unexpired for browser-bound one-time state and
compare-and-swap / per-login serialization for refresh rotation and conditional
revocation; a generic get/put/delete API cannot guarantee those properties.
Do not share state, token, or session keys between sites or logins.

Cloudflare's OAuthProvider currently owns dynamic client registration and its
grant persistence. The Worker advertises `/register` for single-site mode and
tenant-prefixed `/at/<alias>/register` in URL-routed mode; the latter records
tenant bindings through this core. `DcrCapability` is explicitly enabled by
the Cloudflare tenant adapter and controls both tenant discovery metadata and
the registration route; no DCR implementation is supplied by the test adapter.
Future adapters must enable DCR explicitly only when registration routing and
discovery agree, and must design durable client persistence,
redirect/client metadata validation, lifecycle/revocation, abuse controls and
registration tests before advertising an endpoint.
