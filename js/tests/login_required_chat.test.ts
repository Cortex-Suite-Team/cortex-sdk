/**
 * cortex #3180: login_required sign-in over HTTPS and the authenticated session lifecycle.
 *
 * - post-auth tokens are installed before system::auth accepted / system::opened
 * - the pre-auth WebSocket closes without a reconnect; a new one opens with the post-auth token
 * - denial is a local system::auth denied, the pre-auth state stays usable for a retry
 * - a concurrent submit is refused; an in-flight pre-auth refresh never overwrites post-auth tokens
 * - SessionManager-sent tokens in system::auth are never adopted
 */
import { WebSocket } from 'ws';
import { CortexClient, type CortexClientPlatform } from '../src/client.js';
import { startMockServer, FIXED_SESSION_ID } from './mock-server.js';
import { makeClient } from './test-client-factory.js';
import { makeFetch, waitFor } from './helpers.js';
import type { CortexMessage, FetchFn } from '../src/types.js';

function getPrivate(client: object, field: string): unknown {
  return (client as Record<string, unknown>)[field];
}

function authStates(messages: CortexMessage[]): unknown[] {
  return messages.filter((m) => m.type === 'system::auth').map((m) => m.payload['state']);
}

describe('login_required sign-in lifecycle', () => {
  it('installs post-auth tokens before accepted/opened and reopens the channel once', async () => {
    const server = await startMockServer({ authRequired: true, autoInitEcho: true });
    const seen: Array<{ type: string; token: unknown }> = [];
    let client: CortexClient | null = null;
    client = makeClient(server, (msg) => seen.push({ type: msg.type, token: getPrivate(client!, '_accessToken') }));

    try {
      await client.connect();
      expect(server.wsAccessTokens).toEqual(['access_token_v1']);
      await client.sendLogin({ login: 'alice', password: 'pw' });

      expect(seen.filter((m) => m.type !== 'system::pong')).toEqual([
        { type: 'system::auth', token: 'post_auth_access_token' },
        { type: 'system::opened', token: 'post_auth_access_token' },
      ]);
      expect(getPrivate(client, '_refreshToken')).toBe('post_auth_refresh_token');
      expect(server.wsAccessTokens).toEqual(['access_token_v1', 'post_auth_access_token']);
      expect(client.sessionId).toBe(FIXED_SESSION_ID);
      await new Promise((resolve) => setTimeout(resolve, 50));
      // The closed pre-auth socket never triggers a reconnect.
      expect(client.channelState).toBe('OPEN');
      expect(server.wsConnectionCount).toBe(2);
      expect(server.received.filter((f) => f['type'] === 'system::init')).toHaveLength(1);
    } finally {
      await client.disconnect();
      await server.close();
    }
  });

  it('a denial dispatches system::auth denied and a retry can still succeed', async () => {
    const server = await startMockServer({ authRequired: true, autoInitEcho: true });
    const received: CortexMessage[] = [];
    const client = makeClient(server, (msg) => received.push(msg));

    try {
      await client.connect();
      await client.sendLogin({ login: 'alice', password: 'wrong' });
      expect(authStates(received)).toEqual(['denied']);
      expect(client.sessionId).toBeNull();
      expect(client.channelState).toBe('OPEN');

      await client.sendLogin({ login: 'alice', password: 'pw' });
      expect(authStates(received)).toEqual(['denied', 'accepted']);
      expect(client.sessionId).toBe(FIXED_SESSION_ID);
    } finally {
      await client.disconnect();
      await server.close();
    }
  });

  it('a transport failure is surfaced and never leaves the caller submitting', async () => {
    const server = await startMockServer({ authRequired: true, autoInitEcho: true });
    const received: CortexMessage[] = [];
    const client = makeClient(server, (msg) => received.push(msg));

    try {
      await client.connect();
      server.injectError('runtime_gateway_unavailable', { phase: 'auth_token', status: 502 });
      await expect(client.sendLogin({ login: 'alice', password: 'pw' })).rejects.toMatchObject({
        code: 'runtime_gateway_unavailable',
      });
      expect(authStates(received)).toEqual(['denied']);
    } finally {
      await client.disconnect();
      await server.close();
    }
  });

  it('a concurrent submit is refused and only one sign-in reaches the Control Plane', async () => {
    const server = await startMockServer({ authRequired: true, autoInitEcho: true, loginDelayMs: 100 });
    const client = makeClient(server, () => {});

    try {
      await client.connect();
      const first = client.sendLogin({ login: 'alice', password: 'pw' });
      await expect(client.sendLogin({ login: 'alice', password: 'pw' })).rejects.toMatchObject({ code: 'invalid_state' });
      await first;
      expect(server.authTokenBodies.filter((body) => 'login' in body)).toHaveLength(1);
      await expect(client.sendLogin({ login: 'alice', password: 'pw' })).rejects.toMatchObject({ code: 'invalid_state' });
    } finally {
      await client.disconnect();
      await server.close();
    }
  });

  it('a pre-auth refresh finishing after sign-in never overwrites the post-auth token', async () => {
    const expired = `${Buffer.from('{}').toString('base64url')}.${Buffer.from(JSON.stringify({ exp: 1 })).toString('base64url')}.x`;
    const server = await startMockServer({ authRequired: true, autoInitEcho: true, initialAccessToken: expired });
    let releaseRefresh: () => void = () => {};
    const refreshGate = new Promise<void>((resolve) => { releaseRefresh = resolve; });
    const base = makeFetch(server.httpUrl);
    const fetchFn: FetchFn = async (url, init) => {
      if (String(url).endsWith('/auth/refresh')) await refreshGate;
      return base(url, init);
    };
    const platform: CortexClientPlatform = { WS: WebSocket as unknown as CortexClientPlatform['WS'], fetchFn };
    const client = new CortexClient(
      { apiKey: 'test-key', authUrl: server.httpUrl, onMessage: () => {}, connectTimeout: 2000, pingInterval: 60000 },
      platform,
    );

    try {
      await client.connect();
      const staleRefresh = (client as unknown as { _maybeRefreshToken(): Promise<void> })._maybeRefreshToken();
      await client.sendLogin({ login: 'alice', password: 'pw' });
      releaseRefresh();
      await staleRefresh;
      expect(server.refreshCallCount).toBe(1);
      expect(getPrivate(client, '_accessToken')).toBe('post_auth_access_token');
    } finally {
      await client.disconnect();
      await server.close();
    }
  });

  it('tokens inside a server system::auth frame are never adopted', async () => {
    const server = await startMockServer({ autoInitEcho: true });
    const messages: CortexMessage[] = [];
    const client = makeClient(server, (msg) => messages.push(msg));

    try {
      await client.connect();
      const tokenBefore = getPrivate(client, '_accessToken');
      server.broadcast({
        type: 'system::auth', schema: '1.0', session_id: null,
        payload: { state: 'accepted', access_token: 'injected', refresh_token: 'injected' },
        ts: new Date().toISOString(),
      });
      await waitFor(() => messages.some((m) => m.type === 'system::auth'));
      expect(getPrivate(client, '_accessToken')).toBe(tokenBefore);
      expect(getPrivate(client, '_refreshToken')).not.toBe('injected');
    } finally {
      await client.disconnect();
      await server.close();
    }
  });
});
