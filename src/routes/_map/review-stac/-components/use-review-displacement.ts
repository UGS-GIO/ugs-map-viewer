import { useQuery } from '@tanstack/react-query';
import { DISPLACEMENT_ITEM_ID, displacementStyleUrls, itemParquetHref, reviewCatalogQueryOptions, type ReviewCatalog } from '@/lib/map/stac/review-catalog-group';
import { DISPLACEMENT_TYPES, getStyleNameForType, type DisplacementType } from '@/routes/_map/hazards-review/-components/popups/displacement-layers';
import type { DisplacementDataSource } from '@/routes/_map/hazards-review/-components/popups/displacement-data-source';

// Which catalog render draws each displacement type. The active render (vector_symbology) picks the type.
export const RENDER_ID_BY_TYPE: Record<DisplacementType, string> = {
  'Cumulative': 'cumulative',
  'Yearly': 'yearly',
  'Vertical Displacement Rate': 'velocity',
};

const EMPTY_SOURCE: DisplacementDataSource = { kind: 'parquet', parquetUrl: '' };

// Chart hooks look bins up by GeoServer style name, so key the review GL style URLs the same way.
function selectSource(catalog: ReviewCatalog): DisplacementDataSource {
  const byRenderId = displacementStyleUrls(catalog.items);
  const glStyleUrlByStyle: Record<string, string> = {};
  for (const type of DISPLACEMENT_TYPES) {
    const styleName = getStyleNameForType(type);
    const url = byRenderId[RENDER_ID_BY_TYPE[type]];
    if (styleName && url) glStyleUrlByStyle[styleName] = url;
  }
  const parquetUrl = itemParquetHref(catalog.items.find((i) => i.id === DISPLACEMENT_ITEM_ID)) ?? '';
  return { kind: 'parquet', parquetUrl, glStyleUrlByStyle };
}

/** Displacement data from the review geoparquet + review GL styles (never GeoServer). */
export function useReviewDisplacementSource(): DisplacementDataSource {
  const { data } = useQuery({ ...reviewCatalogQueryOptions(), select: selectSource });
  return data ?? EMPTY_SOURCE;
}
