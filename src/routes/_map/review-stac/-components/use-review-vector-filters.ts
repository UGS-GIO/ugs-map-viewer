import { useMemo } from 'react';
import { useSearch } from '@tanstack/react-router';
import type { FilterSpecification } from 'maplibre-gl';
import { toMaplibreFilter } from '@/lib/filter/generators';
import { fromCql } from '@/lib/filter/parse';
import { flattenLeaves, isPMTilesLayer } from '@/lib/map/layer-utils';
import { useGetLayerConfigsData } from '@/hooks/use-get-layer-configs';

/** {layerTitle -> MapLibre filter} for every review layer with a filter schema, from the CQL that
 *  LayerFilterPanel keeps in the shared `filters` URL record. */
export function useReviewVectorFilters(): Record<string, FilterSpecification> {
  const filters = useSearch({ from: '/_map', select: (s) => s.filters });
  const layers = useGetLayerConfigsData('review-stac');
  return useMemo(() => {
    const out: Record<string, FilterSpecification> = {};
    for (const layer of flattenLeaves(layers ?? [], isPMTilesLayer)) {
      const schema = layer.filterSchema;
      const cql = schema ? filters?.[schema.recordKey] : undefined;
      if (!schema || !cql) continue;
      const expr = toMaplibreFilter(schema, fromCql(schema, cql));
      if (expr) out[schema.recordKey] = expr;
    }
    return out;
  }, [filters, layers]);
}
