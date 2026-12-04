# Cortex SDK 1.1.24

`@cortex-suite/sdk` (JavaScript) and `cortex-suite-sdk` (Python).

- **New default Control Plane address.** `DEFAULT_AUTH_URL` is now
  `https://console.cortexsuite.app` (cortex #3181: the Control Plane moved from the public
  website host `cortexsuite.app` to its own host). Sign-in (`/auth/token`) and refresh
  (`/auth/refresh`) go to the new host. No other change.

**Breaking for clients that rely on the default:** older SDK versions keep calling
`https://cortexsuite.app/auth/*`, which is no longer served after the move (no fallback or proxy).
Pass `authUrl` / `auth_url` explicitly or upgrade together with the Control Plane move.

Publish from one frozen release SHA and tag `v1.1.24` at the cutover; then pin Chat Widget to
the exact published version. No release tag, workflow dispatch, or registry publication is
authorized by this source change.
