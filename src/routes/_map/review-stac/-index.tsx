/**
 * /review-stac — a map view whose layers ARE the review STAC catalog (auto-discovered), served
 * same-origin behind review-serving's IAP. Reviewer identity comes from /whoami (IAP). Only functional
 * in the IAP review build; the public build can't reach the private catalog (route guard bounces it).
 */
import { useMemo } from 'react';
import { useSearch } from '@tanstack/react-router';
import { User } from 'lucide-react';
import GenericMapContainer from '@/components/maps/generic-map-container';
import { MapShell } from '@/components/maps/map-shell';
import { useMapContextState } from '@/hooks/use-map-context-state';
import { MapContext } from '@/context/map-context';
import { useWhoami } from '@/hooks/use-whoami';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useReviewVectorFilters } from './-components/use-review-vector-filters';
import { useDisplacementFilterOverride, FeatureCommentsForPopup } from './-components/layer-panels';
import { useReviewDisplacementParquetUrl, useReviewDisplacementGlStyleUrls } from './-components/use-review-displacement';
import { DisplacementSourceProvider, type DisplacementDataSource } from '@/routes/_map/hazards-review/-components/popups/displacement-data-source';
import { DisplacementFilterProvider } from '@/routes/_map/hazards-review/-components/popups/displacement-filter-context';
import { DisplacementAnalysisProvider } from '@/routes/_map/hazards-review/-components/popups/displacement-analysis-context';
import { DisplacementAnalysisHost } from '@/routes/_map/hazards-review/-components/popups/displacement-analysis-host';

export default function ReviewStacMap() {
  // Displacement stats/filters/bins read the review geoparquet + review GL styles (never GeoServer).
  const parquetUrl = useReviewDisplacementParquetUrl();
  const glStyleUrlByStyle = useReviewDisplacementGlStyleUrls();
  const source = useMemo(
    (): DisplacementDataSource => ({ kind: 'parquet', parquetUrl: parquetUrl ?? '', glStyleUrlByStyle }),
    [parquetUrl, glStyleUrlByStyle],
  );
  return (
    <DisplacementSourceProvider value={source}>
      <DisplacementFilterProvider>
        {/* The displacement panel's "Expand" opens a single pop-out owned by this provider + host. */}
        <DisplacementAnalysisProvider>
          <ReviewStacMapContent />
        </DisplacementAnalysisProvider>
      </DisplacementFilterProvider>
    </DisplacementSourceProvider>
  );
}

function ReviewStacMapContent() {
  const { contextValue } = useMapContextState();
  const { email, user } = useWhoami();
  // Schema filters for every layer; the displacement plug-in overrides its own layer with the InSAR expression.
  const vectorLayerFilters = { ...useReviewVectorFilters(), ...useDisplacementFilterOverride() };
  const vectorLayerSymbology = useSearch({ from: '/_map', select: (s) => s.vector_symbology });

  return (
    <MapContext.Provider value={contextValue}>
      <MapShell
        actions={
          <div
            className="flex items-center gap-2 rounded-full border bg-background/95 px-3 py-1.5 text-xs backdrop-blur-sm"
            title={email ?? undefined}
          >
            <Avatar className="size-6">
              <AvatarFallback className="bg-primary/10 text-xs text-primary">
                {user ? user.slice(0, 2).toUpperCase() : <User className="size-3" />}
              </AvatarFallback>
            </Avatar>
            <span className="text-muted-foreground">{user ?? 'signed in'}</span>
          </div>
        }
      >
        <GenericMapContainer
          layerConfigKey="review-stac"
          vectorLayerFilters={vectorLayerFilters}
          vectorLayerSymbology={vectorLayerSymbology}
          popupFeatureRender={(feature, layer) => (
            <FeatureCommentsForPopup layerTitle={layer.layerTitle} properties={feature.properties} />
          )}
        />
      </MapShell>
      {/* Inside MapContext: the pop-out's basin clicks zoom the map. */}
      <DisplacementAnalysisHost />
    </MapContext.Provider>
  );
}
