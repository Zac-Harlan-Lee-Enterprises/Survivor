// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as oidc from 'oidc-client-ts'
import { UserManager } from 'oidc-client-ts'
import { buildOidcSettings, cognitoLogoutParams, withCognitoLogout } from './auth'

const TOKEN = 'https://survivors.auth.us-east-1.amazoncognito.com/oauth2/token'

describe('Cognito sign-out', () => {
  it('derives the Hosted UI logout endpoint from the token endpoint', () => {
    expect(
      withCognitoLogout<{ token_endpoint: string; end_session_endpoint?: string }>({
        token_endpoint: TOKEN,
      }).end_session_endpoint,
    ).toBe('https://survivors.auth.us-east-1.amazoncognito.com/logout')
  })

  it('leaves a provider that already has an end session endpoint alone', () => {
    const md = { token_endpoint: TOKEN, end_session_endpoint: 'https://idp.example/logout' }
    expect(withCognitoLogout(md).end_session_endpoint).toBe('https://idp.example/logout')
  })

  it('sticks on the metadata object the library caches (what signoutRedirect reads)', async () => {
    const manager = new UserManager({
      authority: 'https://cognito-idp.us-east-1.amazonaws.com/us-east-1_pool',
      client_id: 'client',
      redirect_uri: 'https://owner.github.io/Survivor/',
      metadata: {
        issuer: 'https://cognito-idp.us-east-1.amazonaws.com/us-east-1_pool',
        authorization_endpoint:
          'https://survivors.auth.us-east-1.amazoncognito.com/oauth2/authorize',
        token_endpoint: TOKEN,
      },
    })
    withCognitoLogout(await manager.metadataService.getMetadata())
    expect(await manager.metadataService.getEndSessionEndpoint()).toBe(
      'https://survivors.auth.us-east-1.amazoncognito.com/logout',
    )
  })
})

describe('token storage and the real sign-out URL', () => {
  afterEach(() => vi.unstubAllGlobals())

  const memory = () => {
    const data = new Map<string, string>()
    return {
      data,
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
      key: (i: number) => [...data.keys()][i] ?? null,
      get length() {
        return data.size
      },
      clear: () => data.clear(),
    } as unknown as Storage & { data: Map<string, string> }
  }
  const options = {
    authority: 'https://cognito-idp.us-east-1.amazonaws.com/us-east-1_pool',
    clientId: 'client123',
    redirectUri: 'https://owner.github.io/Survivor/',
  }

  it('keeps tokens in sessionStorage and never touches localStorage', async () => {
    const session = memory()
    const local = memory()
    const win = { sessionStorage: session, localStorage: local }
    const settings = buildOidcSettings(options, oidc, win)
    await settings.userStore.set('user', 'tokens')
    expect(session.data.size).toBe(1)
    expect(local.data.size).toBe(0)
  })

  it('starts a sign-in (state and PKCE verifier) without touching localStorage', async () => {
    const session = memory()
    const local = memory()
    // The library's default store is the global localStorage: make any use of it visible.
    vi.stubGlobal('localStorage', local)
    const settings = buildOidcSettings(options, oidc, { sessionStorage: session })
    const client = new oidc.OidcClient({
      ...settings,
      metadata: {
        issuer: options.authority,
        authorization_endpoint:
          'https://survivors.auth.us-east-1.amazoncognito.com/oauth2/authorize',
        token_endpoint: TOKEN,
      },
    })
    await client.createSigninRequest({ state: { returnTo: '#/pick' } })
    expect(session.data.size).toBeGreaterThan(0)
    expect(local.data.size).toBe(0)
  })

  it('builds a Cognito logout URL with client_id and logout_uri alongside id_token_hint', async () => {
    const client = new oidc.OidcClient({
      authority: options.authority,
      client_id: options.clientId,
      redirect_uri: options.redirectUri,
      post_logout_redirect_uri: options.redirectUri,
      metadata: withCognitoLogout({
        issuer: options.authority,
        authorization_endpoint:
          'https://survivors.auth.us-east-1.amazoncognito.com/oauth2/authorize',
        token_endpoint: TOKEN,
      }),
    })
    const request = await client.createSignoutRequest({
      id_token_hint: 'the-id-token',
      extraQueryParams: cognitoLogoutParams(options.clientId, options.redirectUri),
    })
    const url = new URL(request.url)
    expect(`${url.origin}${url.pathname}`).toBe(
      'https://survivors.auth.us-east-1.amazoncognito.com/logout',
    )
    expect(url.searchParams.get('client_id')).toBe('client123')
    expect(url.searchParams.get('logout_uri')).toBe('https://owner.github.io/Survivor/')
    expect(url.searchParams.get('id_token_hint')).toBe('the-id-token')
  })
})
