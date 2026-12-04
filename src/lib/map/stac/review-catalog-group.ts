/**
 * Auto-discovery of the review STAC catalog into map layers.
 *
 * The review app (served behind IAP at /review/app) fetches the review STAC catalog same-origin from
 * `/api/review-catalog` (review-serving crawls the `review/stac` prefix and returns the items). Every
 * mappable item becomes a PMTiles layer via the app's existing STAC resolver, grouped under one
 * "Review" group, so whatever ingest promotes into the review catalog shows up automatically.
 */
import { queryOptions } from '@tanstack/react-query';
import type { GroupLayerProps, LayerProps } from '@/lib/types/mapping-types';
import { resolveStacPMTilesLayer, type StacItem } from '@/lib/map/stac/stac-layer';
import { filterSchemaForItem } from '@/lib/map/stac/stac-filter-schema';

const REVIEW_CATALOG_URL = '/api/review-catalog';

/** Fraction of the server-reported TTL we hold a response for, leaving headroom before expiry. */
const TTL_SAFETY_FACTOR = 0.8;
/** Used when the server omits `ttl_seconds`. */
const FALLBACK_LIFETIME_MS = 5 * 60_000;

export const DISPLACEMENT_ITEM_ID = 'hazards_displacement_contours';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

// Shape check only: the resolver tolerates missing optional fields, but needs id/properties/assets.
function isStacItem(v: unknown): v is StacItem {
  return isRecord(v) && typeof v.id === 'string' && isRecord(v.properties) && isRecord(v.assets);
}

export interface ReviewCatalog {
  items: StacItem[];
  /** How long the response (and its signed asset hrefs) stays usable. */
  lifetimeMs: number;
}

async function loadCatalog(): Promise<ReviewCatalog> {
  const res = await fetch(REVIEW_CATALOG_URL);
  if (!res.ok) throw new Error(`review-catalog ${res.status}`);
  const data: unknown = await res.json();
  const rawItems = isRecord(data) && Array.isArray(data.items) ? data.items : [];
  const ttlSeconds = isRecord(data) ? Number(data.ttl_seconds) : NaN;
  return {
    items: rawItems.filter(isStacItem),
    lifetimeMs: Number.isFinite(ttlSeconds) && ttlSeconds > 0 ? ttlSeconds * 1000 * TTL_SAFETY_FACTOR : FALLBACK_LIFETIME_MS,
  };
}

/** Asset hrefs are short-lived signed URLs, so the catalog goes stale just before the server's TTL. */
export const reviewCatalogQueryOptions = () => queryOptions({
  queryKey: ['review-catalog'],
  queryFn: loadCatalog,
  staleTime: (query) => query.state.data?.lifetimeMs ?? 0,
  retry: false,
});

export function itemTitle(item: StacItem): string {
  const title = item.properties?.title;
  return typeof title === 'string' ? title : item.id;
}

/** An item's geoparquet asset (signed, same-origin). */
export function itemParquetHref(item: StacItem | undefined): string | undefined {
  const assets = item?.assets ?? {};
  return assets.data?.href ?? Object.values(assets).find((a) => a.href.includes('.parquet'))?.href;
}

/** Build the "Review" group. Items without a PMTiles asset (not mappable) are skipped. `parquetUrlFor`
 *  returns a resolver for fresh signed URLs, since the hrefs expire while the layer config stays cached. */
export function reviewCatalogGroup(
  items: StacItem[],
  parquetUrlFor: (itemId: string) => () => Promise<string | undefined>,
): GroupLayerProps | null {
  const layers: LayerProps[] = [];
  for (const item of items) {
    try {
      const title = itemTitle(item);
      const base = resolveStacPMTilesLayer(item, { stacItemId: item.id, title, visible: false });
      base.unclassifiedFallback = true;
      base.filterSchema = filterSchemaForItem(item, title, parquetUrlFor(item.id));
      layers.push(base);
    } catch {
      // no PMTiles asset on this item — not mappable, skip
    }
  }
  if (!layers.length) return null;
  return { type: 'group', title: 'Review', visible: false, layers };
}

/** renderId -> GL style URL for the displacement item, so chart bins come from the review GL styles. */
export function displacementStyleUrls(items: StacItem[]): Record<string, string> {
  const item = items.find((i) => i.id === DISPLACEMENT_ITEM_ID);
  if (!item) return {};
  try {
    const base = resolveStacPMTilesLayer(item, { stacItemId: item.id, title: itemTitle(item) });
    const out: Record<string, string> = {};
    for (const r of base.renders ?? []) if (r.styleUrl) out[r.id] = r.styleUrl;
    return out;
  } catch {
    return {};
  }
}
