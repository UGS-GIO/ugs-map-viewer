import { useCustomLayerList } from '@/hooks/use-custom-layerlist'
import { useGetLayerConfigs } from '@/hooks/use-get-layer-configs'
import { findPMTilesLayerByTitle } from '@/lib/map/layer-utils'
import { LayerFilterPanel } from '@/components/sidebar/filter/layer-filter-panel'
import { layerPanelPlugin } from './layer-panels'

/**
 * Layers sidebar for /review-stac (auto-discovered review catalog layers).
 *
 * No layer is special-cased here. Every layer with a filter schema (from its STAC columns) gets the shared
 * LayerFilterPanel, then its plug-in's bespoke stats + legend if it registered one.
 */
export function ReviewStacLayers() {
  const { layerConfigs, isLoading } = useGetLayerConfigs('review-stac')

  const find = (title: string) => findPMTilesLayerByTitle(layerConfigs ?? [], title)

  const layerList = useCustomLayerList({
    config: layerConfigs,
    hasLayerFilters: (title) => !!find(title)?.filterSchema,
    layerExtrasRender: (title) => {
      const layer = find(title)
      if (!layer) return null
      const plugin = layerPanelPlugin(layer)
      const stats = plugin?.renderStats?.(layer)
      if (!layer.filterSchema && !stats) return null
      return (
        <div className="flex flex-col gap-2 px-2 py-1">
          {layer.filterSchema && <LayerFilterPanel schema={layer.filterSchema} />}
          {stats && <div className="mt-1 border-t border-border/60 pt-2">{stats}</div>}
        </div>
      )
    },
    // Plug-in legend if the layer registered one; otherwise the layer list's default render legend.
    layerLegendRender: (layerConfig) => {
      const layer = find(layerConfig.title ?? '')
      return layer ? layerPanelPlugin(layer)?.renderLegend?.(layer) : undefined
    },
  })

  if (isLoading) {
    return <div className="p-2 text-sm text-muted-foreground">Loading review layers…</div>
  }

  return (
    <div className="max-h-[calc(100vh)] overflow-y-visible" data-tour="layer-panel">
      {layerList}
    </div>
  )
}

