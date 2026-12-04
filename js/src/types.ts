export interface CortexClientOptions {
  apiKey: string;
  workerRef?: string;
  /**
   * Base URL of the Cortex auth service — origin only, no path component.
   * The SDK appends `/auth/token` and `/auth/refresh` automatically.
   * @example "https://console.cortexsuite.app"
   * @default "https://console.cortexsuite.app"
   */
  authUrl?: string;
  onMessage: (message: CortexMessage) => void;
  connectTimeout?: number;
  sessionOpenTimeout?: number;
  sendTimeout?: number;
  resyncTimeout?: number;
  pingInterval?: number;
  pongTimeout?: number;
  staleThreshold?: number;
  /** Internal/debug use only. Disabled by default. */
  debug?: boolean;
}

export interface CortexMessage {
  type: string;
  schema: string;
  session_id?: string;
  seq?: number;
  payload: Record<string, unknown>;
  meta?: Record<string, unknown>;
  ts: string;
}

export type SessionState =
  | 'CREATED'
  | 'INITIALIZING'
  | 'ACTIVE'
  | 'WAITING'
  | 'COMPLETED'
  | 'FAILED'
  | 'STOPPED'
  | 'TIMEOUT'
  | 'CANCELLED';

export type ChannelState =
  | 'CONNECTING'
  | 'OPEN'
  | 'STALE'
  | 'RECONNECTING'
  | 'CLOSED'
  | 'AUTH_FAILED';

export interface NormalAuthTokenResponse {
  auth_required?: false;
  ws_url: string;
  access_token: string;
  refresh_token: string;
  cp_api_url?: string | null;
  runtime_bootstrap: RuntimeBootstrap;
}

export interface AuthRequiredTokenResponse {
  auth_required: true;
  ws_url: string;
  access_token: string;
  refresh_token: string;
  cp_api_url?: string | null;
  auth?: { type: 'system::auth'; payload: Record<string, unknown> };
}

export type AuthTokenResponse = NormalAuthTokenResponse | AuthRequiredTokenResponse;

/** Runtime sign-in credentials; sent only in the HTTPS /auth/token body, never over WebSocket. */
export interface LoginCredentials {
  login: string;
  password: string;
}

export type FileScope = 'session' | 'project';

export type SessionFileOwnerRole = 'user' | 'assistant' | 'operator' | 'system';
export type SessionFileDirection = 'inbound' | 'outbound' | 'internal';
export type SessionFileState = 'available' | 'expired' | 'deleted' | 'quarantined';
export type SessionFileMessageRefKind = 'client_msg_id' | 'turn';

/**
 * Public session-file descriptor, as carried in message `payload.meta.attachments`
 * and `file::list` results. `message_ref` is the owning message's `client_msg_id`
 * (user uploads) or turn id (assistant-generated files). Download with
 * `downloadFile(file_ref)`.
 */
export interface SessionFileDescriptor {
  file_ref: string;
  filename: string;
  content_type: string;
  size: number;
  owner_role: SessionFileOwnerRole;
  direction: SessionFileDirection;
  state: SessionFileState;
  message_ref?: string;
  message_ref_kind?: SessionFileMessageRefKind;
}

export interface FileRef {
  file_ref: string;
  filename?: string;
  content_type?: string;
  size?: number;
  owner_role?: SessionFileOwnerRole;
  direction?: SessionFileDirection;
  state?: SessionFileState;
  message_ref?: string;
  message_ref_kind?: SessionFileMessageRefKind;
  /** Project (Control Plane) files only. */
  scope_type?: string;
  /** Project (Control Plane) files only. */
  scope_id?: string;
  status?: string;
  created_at?: string;
  updated_at?: string;
  expires_at?: string | null;
}

export interface FileListResult {
  files: FileRef[];
  total: number;
}

export interface FileReadyEvent extends FileRef {
  file_ref: string;
}

export interface SessionFileAttachment {
  file_ref: string;
  filename?: string;
  content_type?: string;
  size?: number;
}

export type SessionFileAttachmentInput = string | SessionFileAttachment;

export interface UploadFileOptions {
  sessionId?: string;
  filename?: string;
  contentType?: string;
  sha256?: string;
}

export interface DownloadFileOptions {
  scope?: FileScope;
  sessionId?: string;
  projectId?: string | number;
}

export interface ListFilesOptions {
  scope?: FileScope;
  sessionId?: string;
  projectId?: string | number;
  limit?: number;
  offset?: number;
  includeTrashed?: boolean;
}

export interface PromoteFileOptions {
  projectId: string | number;
}

export interface RuntimeBootstrap {
  execution_mode: string;
  bundle_url: string;
  checksum: string;
  artifact_id?: string;
  artifact_kind?: string;
  run_mode?: string;
  session_context?: Record<string, unknown>;
  trigger_payload?: Record<string, unknown>;
}

export interface SessionIdentityContext {
  tenantId: string | null;
  projectId: string | null;
  deploymentId: string | null;
  releaseId: string | null;
  userId: string | null;
  userUuid: string | null;
  actorKind: string | null;
  actorRef: string | null;
}

export interface SessionCorrespondentContext {
  kind?: string | null;
  id?: string | null;
  name: string;
  title?: string | null;
  subtitle?: string | null;
  avatarUrl?: string | null;
}

export interface SessionContext {
  sessionId: string;
  status: string;
  executionMode: string;
  artifactId: string | null;
  artifactKind: string | null;
  runMode: string | null;
  identity: SessionIdentityContext | null;
  correspondent: SessionCorrespondentContext | null;
}

export interface SendMessageOptions {
  content: string | string[];
  attachments?: SessionFileAttachmentInput[];
  meta?: Record<string, unknown>;
}

export type EscalationReplyAction =
  | 'continue'
  | 'operator_input'
  | 'reply_user';

export type EscalationReplyContent = string | Record<string, unknown>;

export interface ReplyEscalationOptions {
  escalationId: string;
  waitToken: string;
  action: EscalationReplyAction;
  content?: EscalationReplyContent;
  meta?: Record<string, unknown>;
}

export interface HumanAssistanceOption { id: string; label: string }
export interface HumanAssistanceRequest {
  version: 1;
  request_id: string;
  question: string;
  options: HumanAssistanceOption[];
  allow_text: boolean;
  deadline_at: string;
  status: 'pending';
}
export interface HumanAssistanceStatus {
  version: 1;
  request_id: string;
  status: 'reply_accepted' | 'reply_rejected' | 'resolved' | 'expired' | 'revoked' | 'delivery_failed' | 'cancelled';
  client_reply_id?: string;
  reason?: 'unauthorized' | 'duplicate' | 'invalid_answer' | 'late' | 'not_admitted';
}
export type HumanAssistanceNotification =
  | { type: 'human_assistance::request'; payload: HumanAssistanceRequest }
  | { type: 'human_assistance::status'; payload: HumanAssistanceStatus };
export interface ReplyHumanAssistanceOptions {
  requestId: string;
  clientReplyId: string;
  action: 'answer' | 'refuse';
  optionId?: string;
  text?: string;
}

/** Transient UI state emitted by SessionManager. Never stored in transcript. */
export interface SystemStateMessage {
  type: 'system::state';
  payload: {
    content: string[];
    meta: {
      state: 'working' | 'waiting' | 'idle' | 'error';
      label?: string;
      ttl_ms?: number;
      correlation_id?: string;
    };
  };
}

/** Platform-specific WebSocket constructor passed in by each entry point. */
export type WebSocketCtor = new (url: string, protocols: string[]) => WebSocketLike;

export interface WebSocketLike {
  readyState: number;
  bufferedAmount: number;
  binaryType?: string;
  send(data: string | ArrayBuffer | Uint8Array): void;
  close(code?: number, reason?: string): void;
  onopen: ((event: unknown) => void) | null;
  onclose: ((event: { code: number; reason: string | Buffer }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onmessage: ((event: { data: string | ArrayBuffer | ArrayBufferView | Blob }) => void) | null;
}

/** Platform-specific fetch function passed in by each entry point. */
export type FetchFn = (url: string, init: RequestInit) => Promise<Response>;

export interface RequestInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string | FormData | Uint8Array;
}

export interface Response {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
  arrayBuffer?(): Promise<ArrayBuffer>;
  blob?(): Promise<Blob>;
}

/** FormData-like interface (browser FormData or node-compatible). */
export interface FormDataLike {
  append(name: string, value: Blob | string, filename?: string): void;
}
export type FormDataCtor = new () => FormDataLike;
