/**
 * Client for the warehouse review-comments API (served by review-serving under the same origin as the
 * review app, behind IAP). Same `review.*` tables as the internal review viewer, so comments sync —
 * keyed by email (IAP injects the reviewer's @utah.gov address, which review-serving trusts) and item id.
 *
 * Auth: NONE in the client — the app is served behind IAP, so same-origin `/api/*` requests carry the
 * IAP session cookie automatically; review-serving reads the authenticated email from the IAP header.
 * Base URL is same-origin (relative `/api`); VITE_REVIEW_API_URL may override it for local dev.
 */
import { z } from 'zod';

export const REVIEW_API_URL = import.meta.env.VITE_REVIEW_API_URL?.replace(/\/$/, '') ?? '';

// A row comment keys on a STABLE domain key (rowKey = the column name, e.g. 'pk') so a comment resolves
// to the same row across the internal warehouse viewer (parquet/PMTiles) and this app (PostGIS pk).
// rowVal = one row's thread (list); rowVals = create on N rows at once.
export type CommentTarget = {
  kind?: 'item' | 'row' | 'column';
  rowKey?: string;
  rowVal?: string;
  rowVals?: string[];
  column?: string;
};

const CommentSchema = z.object({
  id: z.number(),
  item_ids: z.array(z.string()),
  target_kind: z.enum(['item', 'row', 'column']),
  row_key: z.string().nullable(),            // the stable-key column name (e.g. 'pk') when target_kind = row
  row_key_vals: z.array(z.string()).nullable(), // 1..N stable key values
  column_name: z.string().nullable(),
  parent_id: z.number().nullable(),
  body: z.string(),
  author: z.string(),
  status: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
});
export type Comment = z.infer<typeof CommentSchema>;

const NotificationSchema = z.object({
  id: z.number(),
  actor: z.string(),
  kind: z.enum(['mention', 'reply']),
  seen_at: z.string().nullable(),
  created_at: z.string(),
  comment_id: z.number(),
  body: z.string(),
  item_ids: z.array(z.string()),
  target_kind: z.string(),
  row_key: z.string().nullable(),
  row_key_vals: z.array(z.string()).nullable(),
  column_name: z.string().nullable(),
  parent_id: z.number().nullable(),
});
export type Notification = z.infer<typeof NotificationSchema>;

/** fetch wrapper — same-origin behind IAP, so the IAP session cookie authenticates; no Bearer token. */
async function api<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  const res = await fetch(`${REVIEW_API_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`${res.status} ${detail.slice(0, 200)}`);
  }
  return schema.parse(res.status === 204 ? undefined : await res.json());
}

// Comments for an item (a hazard layer id), optionally narrowed to a row (by stable key value) or column.
export const listComments = (itemId: string, target?: { rowVal?: string; column?: string }) => {
  const q = new URLSearchParams({ item_id: itemId });
  if (target?.rowVal != null) q.set('row_val', target.rowVal);
  if (target?.column) q.set('column', target.column);
  return api(`/api/comments?${q.toString()}`, z.array(CommentSchema));
};

export const createComment = (itemIds: string[], body: string, target?: CommentTarget) => {
  const rowVals = target?.rowVals ?? (target?.rowVal != null ? [target.rowVal] : null);
  return api(`/api/comments`, CommentSchema, {
    method: 'POST',
    body: JSON.stringify({
      item_ids: itemIds,
      body,
      target_kind: target?.kind ?? 'item',
      row_key: target?.rowKey ?? null,
      row_key_vals: rowVals,
      column_name: target?.column ?? null,
    }),
  });
};

export const replyToComment = (parentId: number, body: string) =>
  api(`/api/comments`, CommentSchema, { method: 'POST', body: JSON.stringify({ parent_id: parentId, body }) });

export const setStatus = (id: number, status: string) =>
  api(`/api/comments/${id}`, CommentSchema, { method: 'PATCH', body: JSON.stringify({ status }) });

export const deleteComment = (id: number) =>
  api(`/api/comments/${id}`, z.object({ deleted: z.number() }), { method: 'DELETE' });

export const listReviewers = () => api(`/api/reviewers`, z.array(z.string()));

// Map a hazards-review layer value to the warehouse STAC item id so a comment lands on the SAME thread
// as the internal review viewer. 'hazards:hazards_qfaults_current' → 'hazards_qfaults' (drop the
// workspace prefix + the _current suffix; the matview name already embeds the schema).
export const layerToItemId = (layerValue: string): string =>
  (layerValue.split(':').pop() ?? layerValue).replace(/_current$/, '');

export const listNotifications = (unseen = false) =>
  api(`/api/notifications${unseen ? '?unseen=true' : ''}`, z.array(NotificationSchema));

export const markNotificationsSeen = (ids?: number[]) =>
  api(`/api/notifications/seen`, z.object({ ok: z.boolean() }), { method: 'POST', body: JSON.stringify({ ids: ids ?? null }) });
