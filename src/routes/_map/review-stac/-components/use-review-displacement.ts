import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { DISPLACEMENT_ITEM_ID, displacementStyleUrls, itemParquetHref, reviewCatalogQueryOptions, type ReviewCatalog } from '@/lib/map/stac/review-catalog-group';
import { DISPLACEMENT_TYPES, getStyleNameForType, type DisplacementType } from '@/routes/_map/hazards-review/-components/popups/displacement-layers';

const selectParquetUrl = (c: ReviewCatalog) => itemParquetHref(c.items.find((i) => i.id === DISPLACEMENT_ITEM_ID));
const selectStyleUrls = (c: ReviewCatalog) => displacementStyleUrls(c.items);

/** The review displacement geoparquet URL (for the displacement panel's duckdb-wasm stats/filters). */
export function useReviewDisplacementParquetUrl(): string | undefined {
  const { data } = useQuery({ ...reviewCatalogQueryOptions(), select: selectParquetUrl });
  return data;
}

// Which catalog render draws each displacement type. The active render (vector_symbology) picks the
// type; the bins lookup is keyed by GeoServer style name (what the chart hooks ask for), so we
// translate renderId -> styleName here.
export const RENDER_ID_BY_TYPE: Record<DisplacementType, string> = {
  'Cumulative': 'cumulative',
  'Yearly': 'yearly',
  'Vertical Displacement Rate': 'velocity',
};

/** {styleName -> GL style URL} so the chart's bins parse from the review GL styles, never GeoServer. */
export function useReviewDisplacementGlStyleUrls(): Record<string, string> {
  const { data } = useQuery({ ...reviewCatalogQueryOptions(), select: selectStyleUrls });
  return useMemo(() => {
    const byRenderId = data ?? {};
    const out: Record<string, string> = {};
    for (const type of DISPLACEMENT_TYPES) {
      const renderId = RENDER_ID_BY_TYPE[type];
      const styleName = getStyleNameForType(type);
      const url = byRenderId[renderId];
      if (styleName && url) out[styleName] = url;
    }
    return out;
  }, [data]);
}
