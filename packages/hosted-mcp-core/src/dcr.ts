/** DCR must be advertised only when the adapter actually routes registration
 * to an OAuth engine with durable client persistence and validation. */
export type DcrCapability =
  | { enabled: false }
  | { enabled: true; tokenEndpointAuthMethods: readonly string[] };

export function tenantAuthorizationServerMetadata(
  origin: string,
  alias: string,
  dcr: DcrCapability
): Record<string, unknown> {
  const tenantBase = `${origin}/at/${alias}`;
  return {
    issuer: tenantBase,
    authorization_endpoint: `${tenantBase}/authorize`,
    token_endpoint: `${tenantBase}/token`,
    ...(dcr.enabled ? { registration_endpoint: `${tenantBase}/register` } : {}),
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    ...(dcr.enabled
      ? { token_endpoint_auth_methods_supported: dcr.tokenEndpointAuthMethods }
      : {}),
    scopes_supported: ["openid", "offline_access"],
  };
}
