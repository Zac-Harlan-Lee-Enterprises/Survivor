import { z } from 'zod'
import type { WebStorageStateStore } from 'oidc-client-ts'
import type { Actor, AuthService, Session } from '../interfaces'
import type { HttpClient } from './http'

/**
 * OIDC (Cognito Hosted UI) with Authorization Code + PKCE. The library is
 * loaded lazily so demo builds never ship it. Redirects land on the app's base
 * URL (no hash) — the 404.html shim keeps any deep link intact on GitHub Pages
 * and HashRouter takes over after the callback is consumed.
 */

export interface OidcOptions {
  authority: string
  clientId: string
  /** e.g. https://owner.github.io/Survivor/ */
  redirectUri: string
  http: HttpClient
}

const MeSchema = z.object({
  playerId: z.string(),
  displayName: z.string(),
  isCommissioner: z.boolean(),
})

/**
 * Settings for the OIDC client. Tokens live in sessionStorage, never
 * localStorage: GitHub Pages serves every project site of an owner from one
 * origin (owner.github.io), and localStorage is shared by all of them, so any
 * other site on that origin could read the ID, access and refresh tokens.
 * sessionStorage is per tab, so a member signs in again in a new tab.
 */
export function buildOidcSettings(
  options: Pick<OidcOptions, 'authority' | 'clientId' | 'redirectUri'>,
  oidc: { WebStorageStateStore: typeof WebStorageStateStore },
  win: { sessionStorage: Storage },
) {
  return {
    authority: options.authority,
    client_id: options.clientId,
    redirect_uri: options.redirectUri,
    post_logout_redirect_uri: options.redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    automaticSilentRenew: true,
    // The sign-in handshake (state, PKCE code_verifier) is kept out of localStorage too.
    userStore: new oidc.WebStorageStateStore({ store: win.sessionStorage }),
    stateStore: new oidc.WebStorageStateStore({ store: win.sessionStorage }),
  } as const
}

/**
 * Cognito's /logout needs client_id and logout_uri. oidc-client-ts leaves
 * client_id out of the sign-out URL when it sends id_token_hint, so both are
 * passed explicitly.
 */
export function cognitoLogoutParams(clientId: string, redirectUri: string): Record<string, string> {
  return { client_id: clientId, logout_uri: redirectUri }
}

/**
 * Cognito's OIDC discovery document has no end_session_endpoint, so
 * oidc-client-ts refuses to sign out ("No end session endpoint") and the
 * Hosted UI session would outlive the click. Cognito's logout lives on the
 * Hosted UI domain, which is also where its token endpoint is.
 */
export function withCognitoLogout<
  T extends { end_session_endpoint?: string; token_endpoint?: string },
>(metadata: T): T {
  if (!metadata.end_session_endpoint && metadata.token_endpoint) {
    metadata.end_session_endpoint = new URL('/logout', metadata.token_endpoint).href
  }
  return metadata
}

type UserManagerLike = {
  metadataService: {
    getMetadata(): Promise<{ end_session_endpoint?: string; token_endpoint?: string }>
  }
  getUser(): Promise<{
    access_token: string
    id_token?: string
    expires_at?: number
    expired?: boolean
  } | null>
  signinRedirect(args?: { state?: unknown }): Promise<void>
  signinCallback(): Promise<unknown>
  signoutRedirect(args?: { extraQueryParams?: Record<string, string> }): Promise<void>
  removeUser(): Promise<void>
  events: { addUserLoaded(cb: () => void): void; addUserUnloaded(cb: () => void): void }
}

export function createOidcAuth(
  options: OidcOptions,
): AuthService & { getAccessToken(): Promise<string | null> } {
  let manager: UserManagerLike | null = null
  let session: Session | null = null
  const listeners = new Set<(s: Session | null) => void>()
  const emit = () => {
    for (const l of listeners) l(session)
  }

  const getManager = async (): Promise<UserManagerLike> => {
    if (manager) return manager
    const oidc = await import('oidc-client-ts')
    manager = new oidc.UserManager(
      buildOidcSettings(options, oidc, window),
    ) as unknown as UserManagerLike
    manager.events.addUserLoaded(() => void refreshSession())
    manager.events.addUserUnloaded(() => {
      session = null
      emit()
    })
    return manager
  }

  const getAccessToken = async (): Promise<string | null> => {
    const m = await getManager()
    const user = await m.getUser()
    if (!user || user.expired) return null
    // The API is sent the ID token, not the access token: only the ID token
    // carries the email claim the API links a first sign-in with (a Cognito
    // access token has none), and the HTTP API JWT authorizer accepts it
    // because its `aud` is the app client id.
    return user.id_token ?? null
  }

  const refreshSession = async (): Promise<void> => {
    const token = await getAccessToken()
    if (!token) {
      session = null
      emit()
      return
    }
    const me = await options.http.request('/me', { schema: MeSchema })
    const actor: Actor = {
      playerId: me.playerId,
      displayName: me.displayName,
      isCommissioner: me.isCommissioner,
    }
    session = { actor }
    emit()
  }

  return {
    kind: 'oidc',
    getSession: () => session,
    getAccessToken,
    async signIn() {
      const m = await getManager()
      await m.signinRedirect({ state: { returnTo: window.location.hash } })
    },
    async signOut() {
      const m = await getManager()
      // The metadata object is cached by the library, so fixing it in place sticks.
      withCognitoLogout(await m.metadataService.getMetadata())
      await m.signoutRedirect({
        extraQueryParams: cognitoLogoutParams(options.clientId, options.redirectUri),
      })
    },
    async handleCallback() {
      const params = new URLSearchParams(window.location.search)
      if (params.has('code') && params.has('state')) {
        const m = await getManager()
        const result = (await m.signinCallback()) as { state?: { returnTo?: string } } | undefined
        const returnTo = result?.state?.returnTo ?? ''
        window.history.replaceState({}, '', `${window.location.pathname}${returnTo}`)
        await refreshSession()
        return true
      }
      // Restore an existing session on ordinary loads.
      await refreshSession().catch(() => {
        session = null
        emit()
      })
      return false
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}
