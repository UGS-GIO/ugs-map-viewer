/**
 * Client for the warehouse review-comments API (served by review-serving under the same origin as the
 * review app, behind IAP). Same `review.*` tables as the internal review viewer, so comments sync —
 * keyed by email (IAP injects the reviewer's @utah.gov address, which review-serving trusts) and item id.
 *
 * Auth: NONE in the client — the app is served behind IAP, so same-origin `/api/*` requests carry the
 * IAP session cookie automatically; review-serving reads the authenticated email from the IAP header.
 */
import { z } from 'zod';

// Only the fields the UI reads; zod drops the rest (target/row/column metadata the server also returns).
const CommentSchema = z.object({
  id: z.number(),
  parent_id: z.number().nullable(),
  body: z.string(),
  author: z.string(),
  status: z.string(),
  created_at: z.string(),
});
export type Comment = z.infer<typeof CommentSchema>;

/** A feature's thread: rowKey is the stable-key column (e.g. 'pk'), shared with the internal viewer. */
export type RowTarget = { rowKey: string; rowVal: string };

/** fetch wrapper — same-origin behind IAP, so the IAP session cookie authenticates; no Bearer token. */
async function api<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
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

// Comments for an item, optionally narrowed to one feature's thread.
export const listComments = (itemId: string, rowVal?: string) => {
  const q = new URLSearchParams({ item_id: itemId });
  if (rowVal != null) q.set('row_val', rowVal);
  return api(`/api/comments?${q.toString()}`, z.array(CommentSchema));
};

export const createComment = (itemId: string, body: string, target?: RowTarget) =>
  api(`/api/comments`, CommentSchema, {
    method: 'POST',
    body: JSON.stringify({
      item_ids: [itemId],
      body,
      target_kind: target ? 'row' : 'item',
      row_key: target?.rowKey ?? null,
      row_key_vals: target ? [target.rowVal] : null,
      column_name: null,
    }),
  });

export const replyToComment = (parentId: number, body: string) =>
  api(`/api/comments`, CommentSchema, { method: 'POST', body: JSON.stringify({ parent_id: parentId, body }) });

export const setStatus = (id: number, status: string) =>
  api(`/api/comments/${id}`, CommentSchema, { method: 'PATCH', body: JSON.stringify({ status }) });

export const deleteComment = (id: number) =>
  api(`/api/comments/${id}`, z.object({ deleted: z.number() }), { method: 'DELETE' });

export const listReviewers = () => api(`/api/reviewers`, z.array(z.string()));
