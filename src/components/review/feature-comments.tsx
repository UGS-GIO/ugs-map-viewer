/**
 * Per-feature review comments, gated on the layer having a DURABLE key.
 *
 * A feature comment is only meaningful if it can re-find the same feature after the data is reingested.
 * `feature_id` and (on some layers) `objectid` are positional — they renumber when rows are added or
 * removed — so anchoring to them would silently move a comment onto a different feature. Rather than do
 * that, layers without a durable key get an explicit "not available" note and keep layer-level comments.
 */
import type { GeoJsonProperties } from 'geojson';
import { ReviewComments } from './review-comments';

// Warehouse convention: every reviewable table carries a durable `pk`.
const STABLE_KEY = 'pk';

export function FeatureComments({ itemId, properties, layerTitle }: {
  itemId: string;
  properties: GeoJsonProperties | null | undefined;
  layerTitle?: string;
}) {
  const value = properties?.[STABLE_KEY];

  if (value == null || value === '') {
    return (
      <div className="rounded-md border border-dashed bg-muted/30 p-2 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">Feature comments unavailable</span> — this layer has
        no durable per-feature key (<code>{STABLE_KEY}</code>), so a comment couldn&apos;t reliably stay on
        this feature after the data is reprocessed. Use the layer-level Review Comments panel instead.
      </div>
    );
  }

  return (
    <ReviewComments
      itemId={itemId}
      target={{ rowKey: STABLE_KEY, rowVal: String(value) }}
      label={`Comments on this feature${layerTitle ? ` — ${layerTitle}` : ''}`}
    />
  );
}
