/**
 * Per-layer plug-ins for layers that need more than their generic filters: bespoke stats and legend,
 * keyed by STAC item id. Displacement is the first: one catalog layer whose active render (the shared
 * `vector_symbology` param) picks the displacement type, scoping the InSAR analytics to it.
 */
import type { ReactNode } from 'react';
import type { FilterSpecification } from 'maplibre-gl';
import type { GeoJsonProperties } from 'geojson';
import type { PMTilesLayerProps } from '@/lib/types/mapping-types';
import { FeatureComments } from '@/components/review/feature-comments';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useVectorSymbology } from '@/components/sidebar/filter/symbology-legend';
import { DISPLACEMENT_ITEM_ID } from '@/lib/map/stac/review-catalog-group';
import { findPMTilesLayerByTitle, flattenLeaves, isPMTilesLayer } from '@/lib/map/layer-utils';
import { useGetLayerConfigsData } from '@/hooks/use-get-layer-configs';
import { renderDisplacementLayerPanel } from '@/routes/_map/hazards-review/-components/popups/displacement-layer-panel';
import { renderDisplacementLegendForTitle } from '@/routes/_map/hazards-review/-components/popups/displacement-legend';
import { useDisplacementVectorFilters } from '@/routes/_map/hazards-review/-components/popups/displacement-vector-filters';
import { DISPLACEMENT_TYPES, type DisplacementType } from '@/routes/_map/hazards-review/-components/popups/displacement-layers';
import { RENDER_ID_BY_TYPE } from './use-review-displacement';

export interface LayerPanelPlugin {
  /** Bespoke analytics, rendered under the layer's generic filter controls. */
  renderStats?: (layer: PMTilesLayerProps) => ReactNode;
  /** Bespoke legend, replacing the default render legend. */
  renderLegend?: (layer: PMTilesLayerProps) => ReactNode;
}

const LAYER_PANEL_PLUGINS: Record<string, LayerPanelPlugin> = {
  [DISPLACEMENT_ITEM_ID]: {
    renderStats: (layer) => <DisplacementStats layer={layer} />,
    renderLegend: (layer) => <DisplacementLegendForActiveType layer={layer} />,
  },
};

export function layerPanelPlugin(layer: PMTilesLayerProps): LayerPanelPlugin | undefined {
  return layer.stacItemId ? LAYER_PANEL_PLUGINS[layer.stacItemId] : undefined;
}

/* ------------------------------------------------------------------ displacement plug-in */

// The bespoke InSAR panel is written per displacement TYPE and keys off these registry titles. The map
// layer is the single catalog layer; these titles are internal to the plug-in only.
const PER_TYPE_REVIEW_TITLE: Record<DisplacementType, string> = {
  'Cumulative': 'Displacement Contours - Cumulative: Review',
  'Yearly': 'Displacement Contours - Yearly: Review',
  'Vertical Displacement Rate': 'Displacement Contours - Vertical Displacement Rate: Review',
};

const typeForRender = (renderId: string | undefined): DisplacementType =>
  DISPLACEMENT_TYPES.find((t) => RENDER_ID_BY_TYPE[t] === renderId) ?? 'Cumulative';

/** Active displacement type, read from the layer's active render. */
function useActiveType(layer?: PMTilesLayerProps): DisplacementType {
  const { value } = useVectorSymbology(layer?.title ?? '');
  return typeForRender(value || layer?.defaultRenderId || layer?.renders?.[0]?.id);
}

function DisplacementStats({ layer }: { layer: PMTilesLayerProps }) {
  const type = useActiveType(layer);
  const { setValue } = useVectorSymbology(layer.title ?? '');
  return (
    <div className="flex flex-col gap-2">
      <ToggleGroup
        type="single"
        size="sm"
        value={type}
        onValueChange={(next) => {
          const picked = DISPLACEMENT_TYPES.find((t) => t === next);
          if (picked) setValue(RENDER_ID_BY_TYPE[picked]);
        }}
        aria-label="Displacement type"
      >
        {DISPLACEMENT_TYPES.map((t) => (
          <ToggleGroupItem key={t} value={t} className="text-xs">{t}</ToggleGroupItem>
        ))}
      </ToggleGroup>
      {renderDisplacementLayerPanel(PER_TYPE_REVIEW_TITLE[type])}
    </div>
  );
}

function DisplacementLegendForActiveType({ layer }: { layer: PMTilesLayerProps }) {
  return <>{renderDisplacementLegendForTitle(PER_TYPE_REVIEW_TITLE[useActiveType(layer)])}</>;
}

/**
 * Per-feature review comments in the popup. Resolves the clicked feature's layer to its STAC item id
 * (the comment thread key, shared with the internal review viewer) and its declared stable key.
 */
export function FeatureCommentsForPopup({ layerTitle, properties }: {
  layerTitle: string;
  properties: GeoJsonProperties;
}) {
  const layers = useGetLayerConfigsData('review-stac') ?? [];
  const layer = findPMTilesLayerByTitle(layers, layerTitle);
  if (!layer?.stacItemId) return null;
  return (
    <FeatureComments
      itemId={layer.stacItemId}
      properties={properties}
      stableKey={layer.stableKey}
      layerTitle={layer.title}
    />
  );
}

/** Map filter for the displacement layer: the InSAR panel's year/basin/quality/threshold expression for
 *  the active type (includes `type == X`), re-keyed onto the single catalog layer's title. */
export function useDisplacementFilterOverride(): Record<string, FilterSpecification> {
  const layers = useGetLayerConfigsData('review-stac') ?? [];
  const layer = flattenLeaves(layers, isPMTilesLayer).find((l) => l.stacItemId === DISPLACEMENT_ITEM_ID);
  const type = useActiveType(layer);
  const byPerTypeTitle = useDisplacementVectorFilters();
  if (!layer?.title) return {};
  const expr = byPerTypeTitle[PER_TYPE_REVIEW_TITLE[type]];
  return expr ? { [layer.title]: expr } : {};
}
