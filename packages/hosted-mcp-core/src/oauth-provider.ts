/** Parsed client authorization request. An adapter must enforce PKCE, client
 * redirect URI validation, scope and resource binding before completing it. */
export interface OAuthAuthRequest {
  responseType: string;
  clientId: string;
  redirectUri: string;
  scope: string[];
  state: string;
  codeChallenge?: string;
  codeChallengeMethod?: string;
  resource?: string | string[];
}

/** OAuth engine operations used by the hosted authorization flow.
 * The engine owns its own grant/code/token persistence, separate from CMS credentials.
 * Revocation must invalidate the grant and every downstream token minted from it. */
export interface OAuthProviderHelpers {
  parseAuthRequest(request: Request): Promise<OAuthAuthRequest>;
  completeAuthorization(options: {
    request: OAuthAuthRequest;
    userId: string;
    metadata: unknown;
    scope: string[];
    props: unknown;
  }): Promise<{ redirectTo: string }>;
  lookupClient(clientId: string): Promise<unknown>;
  revokeGrant(grantId: string, userId: string): Promise<void>;
}
