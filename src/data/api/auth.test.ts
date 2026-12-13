import { describe, expect, it } from 'vitest'
import { UserManager } from 'oidc-client-ts'
import { withCognitoLogout } from './auth'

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
