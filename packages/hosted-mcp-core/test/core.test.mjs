import assert from "node:assert/strict";
import { test } from "node:test";
import {
  renderConsentScreen,
  setFlowCookieHeader,
  hasMatchingFlowCookie,
  grantResource,
  validateResourceMatch,
  buildPrefixRegex,
  extractSiteIdFromResource,
  putClientBinding,
  hasClientBinding,
  getClientTenant,
  revokeClient,
  tenantAuthorizationServerMetadata,
} from "../dist/index.js";
import { createMemoryBindingStore } from "./memory-binding-store.mjs";

test("Node can render consent and enforce browser-bound authorization", () => {
  const state = "a".repeat(64);
  const html = renderConsentScreen({
    clientId: "client-a",
    umbracoBaseUrl: "https://cms.example",
    scopes: ["openid"],
    redirectUri: "https://client.example/callback",
    actionUrl: "https://host.example/authorize",
    state,
  });
  assert.match(html, /client-a/);
  const cookie = setFlowCookieHeader("consent", state);
  assert.match(cookie, /Secure; HttpOnly; SameSite=Lax/);
  const request = new Request("https://host.example/authorize", {
    headers: { Cookie: cookie.split(";")[0] },
  });
  assert.equal(hasMatchingFlowCookie(request, "consent", state), true);
  assert.equal(hasMatchingFlowCookie(request, "state", state), false);
});

test("resource policy rejects cross-site and multiple audiences", () => {
  const origin = "https://host.example";
  const prefix = buildPrefixRegex("/at/:siteId");
  assert.equal(grantResource(undefined, origin), origin);
  assert.equal(extractSiteIdFromResource(`${origin}/at/tenant-a`, prefix), "tenant-a");
  assert.equal(validateResourceMatch(`${origin}/at/tenant-b`, `${origin}/at/tenant-a`).ok, false);
  assert.equal(validateResourceMatch(
    [`${origin}/at/tenant-a`, `${origin}/at/tenant-b`],
    `${origin}/at/tenant-a`
  ).ok, false);
});

test("tenant bindings isolate clients and support revocation", async () => {
  const storage = createMemoryBindingStore();
  await putClientBinding(storage, "tenant-a", "client-a");
  assert.equal(await hasClientBinding(storage, "tenant-a", "client-a"), true);
  assert.equal(await hasClientBinding(storage, "tenant-b", "client-a"), false);
  assert.equal(await getClientTenant(storage, "client-a"), "tenant-a");
  await revokeClient(storage, "client-a");
  assert.equal(await getClientTenant(storage, "client-a"), null);
  assert.equal(await hasClientBinding(storage, "tenant-a", "client-a"), false);
});

test("discovery advertises registration only with explicit DCR capability", () => {
  const disabled = tenantAuthorizationServerMetadata("https://host.example", "a", {
    enabled: false,
  });
  assert.equal("registration_endpoint" in disabled, false);
  const enabled = tenantAuthorizationServerMetadata("https://host.example", "a", {
    enabled: true,
    tokenEndpointAuthMethods: ["none"],
  });
  assert.equal(enabled.registration_endpoint, "https://host.example/at/a/register");
  assert.deepEqual(enabled.token_endpoint_auth_methods_supported, ["none"]);
});
