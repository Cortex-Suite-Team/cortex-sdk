# Cortex SDK 1.1.23

Release candidate for `@cortex-suite/sdk` (JavaScript). `cortex-suite-sdk` (Python) is
version-aligned only: it never produced a runtime login frame and has no functional change.

- **Runtime sign-in over HTTPS only.** `CortexClient.sendLogin({ login, password })` keeps its
  public signature but now posts the credentials to the existing `POST /auth/token` endpoint
  (together with the API key, `worker_ref` and frontend UUID). The Control Plane verifies them
  itself; credentials are never sent over the WebSocket, persisted, or put in a URL.
- On success the SDK installs the post-auth tokens first, dispatches a local
  `system::auth { state: "accepted" }`, closes the pre-auth WebSocket without a reconnect,
  opens an authenticated one and sends the usual `system::init`; `system::opened` comes only
  from the real Session Manager session (an existing internal chat is resumed server-side).
- Wrong credentials dispatch a local `system::auth { state: "denied" }` and the pre-auth state
  stays usable for another attempt. Transport/gateway errors also dispatch `denied` and reject
  `sendLogin`. A concurrent or out-of-state `sendLogin` rejects with `invalid_state`.
- A token refresh started with the pre-auth refresh token can no longer overwrite the
  post-auth tokens; tokens inside a server `system::auth` frame are no longer adopted.

**Breaking for login_required workers:** Session Manager rejects the retired `system::login`
WebSocket frame (`forbidden_message_type`). Clients signing in to login_required workers must
upgrade together with the matching Control Plane / Session Manager release (cortex #3180).
Public (non-login) flows are unchanged.

Publish from one frozen release SHA and tag `v1.1.23`; then pin Chat Widget to the exact
published version. No release tag, workflow dispatch, or registry publication is authorized
by this source change.
