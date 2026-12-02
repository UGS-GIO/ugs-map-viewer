import { useMemo, useState, memo, useCallback, useRef, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Shrink } from "lucide-react"
import { Pager } from "@/components/ui/pager"
import { PopupContentDisplay } from "@/components/maps/popups/popup-content-display"
import { useGetPopupButtons } from "@/hooks/use-get-popup-buttons"
import { useZoomToFeature } from "@/hooks/use-zoom-to-feature"
import { loadCogMetadata, computeCogPixelPolygon } from "@/hooks/use-cog-metadata"
import { HIGHLIGHT_COLORS } from "@/lib/map/cog/setup"
import type { HighlightFeature } from "@/components/maps/types"
import { clearHoveredFeature, setHoveredFeature, useHoveredFeature } from "@/lib/map/hovered-feature"
import { HIGHLIGHT_COLOR, HOVER_HIGHLIGHT_COLOR } from "@/components/maps/constants"
import { cn } from "@/lib/utils"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from "@/components/ui/tooltip"
import { useBulkRelatedTable, RelatedDataMap } from "@/hooks/use-bulk-related-table"
import { ExtendedFeature, LayerContentProps, hasRasterData, getLayerCountText } from "./types"
import type { RelatedTable } from "@/lib/types/mapping-types"

const POPUP_PAGE_SIZE = 10

interface PopupButtonsProps {
    feature: ExtendedFeature;
    sourceCRS: string;
    maxZoomLevel?: number;
    onZoom: (feature: ExtendedFeature, sourceCRS: string, maxZoomLevel?: number) => void;
    extraButtons: React.ReactNode[] | null;
}

const PopupButtons = memo(({ feature, sourceCRS, maxZoomLevel, onZoom, extraButtons }: PopupButtonsProps) => (
    <div className="flex justify-start gap-2">
        <Button variant="ghost" onClick={() => onZoom(feature, sourceCRS, maxZoomLevel)} className="flex gap-x-2">
            <Shrink className="h-5 w-5" />
            <span className="hidden md:flex">Zoom to Feature</span>
            <span className="md:hidden">Zoom</span>
        </Button>
        {extraButtons && extraButtons.map((button) => button)}
    </div>
));
PopupButtons.displayName = 'PopupButtons';

interface PopupContentWithPaginationProps {
    layerContent: LayerContentProps[]
    onHighlightChange?: (features: HighlightFeature[]) => void
    /** The highlighted results, marked on their cards */
    activeFeatures?: HighlightFeature[]
    clickPoint?: { lng: number; lat: number } | null
    /** Optional render-prop for content shown under each layer's heading */
    layerHeaderExtras?: (layer: LayerContentProps) => React.ReactNode
    /** Optional render-prop for content shown at the top of each feature card, above the zoom button */
    featureTopExtras?: (feature: ExtendedFeature, layer: LayerContentProps) => React.ReactNode
    /** Optional render-prop for content shown inside each feature card */
    featureExtras?: (feature: ExtendedFeature, layer: LayerContentProps) => React.ReactNode
    /** Called (and awaited) right before zooming to a feature/pixel — collapses whatever's covering the map. */
    onBeforeZoom?: () => void | Promise<void>
}

const FeatureCard = memo(({
    layer,
    feature,
    buttons,
    handleZoomToFeature,
    bulkRelatedData,
    relatedLoading,
    featureTopExtras,
    featureExtras,
    active,
    onSelect,
}: {
    layer: LayerContentProps,
    feature: ExtendedFeature,
    buttons: React.ReactNode[] | null,
    handleZoomToFeature: (feature: ExtendedFeature, sourceCRS: string, maxZoomLevel?: number) => void,
    bulkRelatedData?: RelatedDataMap[],
    relatedLoading?: boolean,
    featureTopExtras?: (feature: ExtendedFeature, layer: LayerContentProps) => React.ReactNode,
    featureExtras?: (feature: ExtendedFeature, layer: LayerContentProps) => React.ReactNode,
    active: boolean,
    onSelect: (feature: HighlightFeature) => void,
}) => {
    const hoverTarget = useMemo<HighlightFeature | null>(() => feature.geometry
        ? { id: feature.id ?? '', geometry: feature.geometry, properties: feature.properties ?? {}, layerTitle: feature.namespace }
        : null, [feature])
    const hovered = useHoveredFeature() === hoverTarget && !!hoverTarget
    // Only this card's preview: another card may already own the hover
    const clearHover = () => clearHoveredFeature(hoverTarget)
    // Paging or closing the popup unmounts the card under the pointer without a pointerleave
    useEffect(() => () => clearHoveredFeature(hoverTarget), [hoverTarget])

    return (
        <div
            className={cn(
                "relative space-y-2 p-3 pl-4 rounded-lg border bg-card shadow-sm transition-colors",
                hoverTarget && "cursor-pointer",
                // Hover skips the tint: blue on a tinted dark card falls under 3:1
                active ? "border-foreground/40 bg-accent" : "border-border",
            )}
            aria-current={active || undefined}
            // Touch fires enter then leave on every tap, so only a mouse previews.
            // The selected card doesn't preview: blue would cover its yellow.
            onPointerEnter={(e) => { if (e.pointerType === 'mouse' && !active) setHoveredFeature(hoverTarget) }}
            onPointerLeave={clearHover}
            onClick={(e) => {
                // Buttons, links and selected text keep their own behavior
                if (!hoverTarget || (e.target instanceof Element && e.target.closest('a, button')) || window.getSelection()?.toString()) return
                clearHover()
                onSelect(hoverTarget)
            }}
        >
            {/* Bar in the map's colors: yellow selected, blue previewing. In light mode the yellow
                needs its dark edges for 3:1 against the card; on dark it clears that alone */}
            {(active || hovered) && (
                <span
                    aria-hidden="true"
                    className={cn(
                        "absolute inset-y-0 left-0 w-1.5 rounded-l-md",
                        active && "border-x border-black/50 dark:border-transparent",
                    )}
                    style={{ backgroundColor: active ? HIGHLIGHT_COLOR : HOVER_HIGHLIGHT_COLOR }}
                />
            )}
            {featureTopExtras?.(feature, layer)}
            <PopupButtons
                feature={feature}
                sourceCRS={layer.sourceCRS}
                maxZoomLevel={layer.maxZoomLevel}
                onZoom={handleZoomToFeature}
                extraButtons={buttons}
            />
            <PopupContentDisplay
                layer={layer}
                feature={feature}
                layout={layer.popupFields &&
                    Object.keys(layer.popupFields).length > 5 ? "grid" : "stacked"}
                bulkRelatedData={bulkRelatedData}
                relatedLoading={relatedLoading}
            />
            {featureExtras?.(feature, layer)}
        </div>
    )
});
FeatureCard.displayName = 'FeatureCard';

// Renders a layer's features with internal pagination so popup DOM stays small
// even when layer.features has thousands of entries (cap is 10k per WFS query).
const PaginatedFeatureList = memo(({
    layer,
    buttons,
    handleZoomToFeature,
    bulkRelatedData,
    relatedLoading,
    featureTopExtras,
    featureExtras,
    activeFeatures,
    onSelect,
}: {
    layer: LayerContentProps,
    buttons: React.ReactNode[] | null,
    handleZoomToFeature: (feature: ExtendedFeature, sourceCRS: string, maxZoomLevel?: number) => void,
    bulkRelatedData?: RelatedDataMap[],
    relatedLoading?: boolean,
    featureTopExtras?: (feature: ExtendedFeature, layer: LayerContentProps) => React.ReactNode,
    featureExtras?: (feature: ExtendedFeature, layer: LayerContentProps) => React.ReactNode,
    activeFeatures?: HighlightFeature[],
    onSelect: (feature: HighlightFeature) => void,
}) => {
    const [page, setPage] = useState(0)
    const total = layer.features.length
    const totalPages = Math.max(1, Math.ceil(total / POPUP_PAGE_SIZE))
    const safePage = Math.min(page, totalPages - 1)
    const start = safePage * POPUP_PAGE_SIZE
    const end = Math.min(start + POPUP_PAGE_SIZE, total)
    const slice = useMemo(() => layer.features.slice(start, end), [layer.features, start, end])

    return (
        <>
            <Pager
                page={safePage}
                totalPages={totalPages}
                total={total}
                pageSize={POPUP_PAGE_SIZE}
                onPageChange={setPage}
                className="pb-1"
            />
            {slice.map((feature, idx) => (
                <FeatureCard
                    key={`${feature.id ?? start + idx}`}
                    layer={layer}
                    feature={feature}
                    buttons={buttons}
                    handleZoomToFeature={handleZoomToFeature}
                    bulkRelatedData={bulkRelatedData}
                    relatedLoading={relatedLoading}
                    featureTopExtras={featureTopExtras}
                    featureExtras={featureExtras}
                    // Geometry identity: ids repeat across layers and default to 0
                    active={!!feature.geometry && !!activeFeatures?.some((a) => a.geometry === feature.geometry)}
                    onSelect={onSelect}
                />
            ))}
        </>
    )
})
PaginatedFeatureList.displayName = 'PaginatedFeatureList'

// Raster-only card for layers with no vector features but with raster data.
// COG layers get a "Zoom to Pixel" button — snaps click to COG's grid and zooms to that cell.
const RasterOnlyCard = memo(({
    layer, clickPoint, onZoomToPixel,
}: {
    layer: LayerContentProps
    clickPoint?: { lng: number; lat: number } | null
    onZoomToPixel?: (layer: LayerContentProps, clickPoint: { lng: number; lat: number }) => void
}) => {
    const showZoomButton = layer.sourceKind === 'cog' && clickPoint && onZoomToPixel
    return (
        <div className="space-y-2 p-3 rounded-lg border border-border bg-card shadow-sm">
            <PopupContentDisplay
                layer={layer}
                feature={undefined}
                layout="stacked"
            />
            {showZoomButton && (
                <Button variant="ghost" onClick={() => onZoomToPixel(layer, clickPoint)} className="flex gap-x-2">
                    <Shrink className="h-5 w-5" />
                    <span className="hidden md:flex">Zoom to Pixel</span>
                    <span className="md:hidden">Zoom</span>
                </Button>
            )}
        </div>
    )
});
RasterOnlyCard.displayName = 'RasterOnlyCard';

const PopupContentWithPaginationInner = ({ layerContent, onHighlightChange, activeFeatures, clickPoint, layerHeaderExtras, featureTopExtras, featureExtras, onBeforeZoom }: PopupContentWithPaginationProps) => {
    const { zoomTo: zoomToFeatureRaw } = useZoomToFeature({ onHighlightChange })

    // Awaits onBeforeZoom (drawer collapse) before fitBounds runs.
    const zoomTo = useCallback(async (
        feature: ExtendedFeature,
        sourceCRS: string,
        options?: Parameters<typeof zoomToFeatureRaw>[2]
    ) => {
        await onBeforeZoom?.()
        zoomToFeatureRaw(feature, sourceCRS, options)
    }, [zoomToFeatureRaw, onBeforeZoom])

    const handleZoomToPixel = useCallback(async (layer: LayerContentProps, point: { lng: number; lat: number }) => {
        const cogUrl = layer.rasterSource?.url
        if (!cogUrl) return
        const metadata = await loadCogMetadata(cogUrl)
        if (!metadata) return
        const polygon = computeCogPixelPolygon(point, metadata)
        if (!polygon) return
        zoomTo({
            type: 'Feature',
            id: `${layer.layerTitle}-pixel`,
            geometry: polygon,
            properties: {},
            namespace: layer.layerTitle,
        }, 'EPSG:4326', { maxZoom: 16 })
    }, [zoomTo])
    const handleSelect = useCallback((feature: HighlightFeature) => onHighlightChange?.([feature]), [onHighlightChange])
    const buttons = useGetPopupButtons()
    // -1 = "All", 0+ = specific layer index
    const [selectedLayerIndex, setSelectedLayerIndex] = useState(-1)

    // Track content key to reset to "All" when content changes
    const layerKey = useMemo(
        () => layerContent.map(l => `${l.groupLayerTitle}|${l.layerTitle}`).join(','),
        [layerContent]
    )
    const prevLayerKeyRef = useRef(layerKey)

    // Reset to "All" and highlight first feature when content changes
    if (prevLayerKeyRef.current !== layerKey) {
        prevLayerKeyRef.current = layerKey
        setSelectedLayerIndex(-1)
        // Highlight first feature of new content
        if (layerContent.length > 0 && layerContent[0].features.length > 0) {
            const firstFeature = layerContent[0].features[0]
            if (firstFeature.geometry) {
                onHighlightChange?.([{
                    id: firstFeature.id as string | number,
                    geometry: firstFeature.geometry,
                    properties: firstFeature.properties || {},
                    layerTitle: firstFeature.namespace,
                }])
            }
        }
    }

    // Total count across all layers (includes raster-only as 1)
    const totalCount = useMemo(() => {
        let count = 0
        for (const layer of layerContent) {
            count += layer.features?.length || 0
            // Count raster-only layers as 1 result
            if (layer.features.length === 0 && hasRasterData(layer)) {
                count += 1
            }
        }
        return count
    }, [layerContent])

    // Fetch every layer's related tables in one bulk query. Each layer gets its own
    // slice of the results, so overlapping layers (e.g. fields over wells) don't share a config.
    const bulkFetchConfig = useMemo(() => {
        const tables: RelatedTable[] = [];
        const offsets = new Map<LayerContentProps, number>();
        const allTargetValues: string[] = [];
        for (const layer of layerContent) {
            if (!layer.relatedTables?.length) continue;
            offsets.set(layer, tables.length);
            tables.push(...layer.relatedTables);
            for (const feature of layer.features) {
                for (const table of layer.relatedTables) {
                    const targetValue = feature.properties?.[table.targetField!];
                    if (targetValue) {
                        allTargetValues.push(String(targetValue));
                    }
                }
            }
        }
        return { tables: tables.length ? tables : undefined, values: allTargetValues, offsets };
    }, [layerContent])

    // Bulk fetch related data for all features at once
    const { dataByTable, isLoading: relatedLoading } = useBulkRelatedTable(
        bulkFetchConfig.tables,
        bulkFetchConfig.values
    )

    const relatedDataByLayer = useMemo(() => {
        const byLayer = new Map<LayerContentProps, RelatedDataMap[]>();
        for (const [layer, offset] of bulkFetchConfig.offsets) {
            byLayer.set(layer, dataByTable.slice(offset, offset + (layer.relatedTables?.length ?? 0)));
        }
        return byLayer;
    }, [bulkFetchConfig.offsets, dataByTable])

    // Handle layer change via dropdown
    const handleLayerChange = useCallback((index: number) => {
        setSelectedLayerIndex(index)
        // Highlight first feature of selected layer (or first layer if "All")
        const targetLayer = index === -1 ? layerContent[0] : layerContent[index]
        if (targetLayer?.features.length > 0 && targetLayer.features[0].geometry) {
            onHighlightChange?.([{
                id: targetLayer.features[0].id as string | number,
                geometry: targetLayer.features[0].geometry,
                properties: targetLayer.features[0].properties || {},
                layerTitle: targetLayer.features[0].namespace,
            }])
        }
    }, [layerContent, onHighlightChange])

    const handleZoomToFeature = (feature: ExtendedFeature, sourceCRS: string, maxZoomLevel?: number) => {
        zoomTo(feature, sourceCRS, { maxZoom: maxZoomLevel })
    }

    // If no layers, return null
    if (layerContent.length === 0) return null;

    // Determine what to show
    const showAll = selectedLayerIndex === -1
    const selectedLayer = showAll ? null : layerContent[selectedLayerIndex]

    return (
        <div className="flex flex-col gap-3 select-text">
            {/* Layer dropdown */}
            <div className="px-2">
                <TooltipProvider>
                    <Select
                        value={String(selectedLayerIndex)}
                        onValueChange={(value) => handleLayerChange(Number(value))}
                    >
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <SelectTrigger aria-label="Choose which layer's results to show" className="w-full">
                                    <SelectValue />
                                </SelectTrigger>
                            </TooltipTrigger>
                            <TooltipContent side="bottom" className="max-w-xs">
                                {selectedLayerIndex === -1
                                    ? `All (${totalCount} result${totalCount !== 1 ? 's' : ''})`
                                    : `${layerContent[selectedLayerIndex]?.layerTitle || layerContent[selectedLayerIndex]?.groupLayerTitle} (${layerContent[selectedLayerIndex] ? getLayerCountText(layerContent[selectedLayerIndex]) : '0 features'})`
                                }
                            </TooltipContent>
                        </Tooltip>
                        <SelectContent>
                            <SelectItem value="-1">
                                All ({totalCount} result{totalCount !== 1 ? 's' : ''})
                            </SelectItem>
                            {layerContent.map((layer, index) => {
                                const title = layer.layerTitle || layer.groupLayerTitle
                                return (
                                    <SelectItem key={`${title}-${index}`} value={String(index)}>
                                        {title} ({getLayerCountText(layer)})
                                    </SelectItem>
                                )
                            })}
                        </SelectContent>
                    </Select>
                </TooltipProvider>
            </div>

            {/* Features list */}
            <div className="space-y-3 px-2">
                {showAll ? (
                    // Show all features grouped by layer
                    layerContent.map((layer, layerIdx) => {
                        const hasFeatures = layer.features.length > 0;
                        const hasRaster = hasRasterData(layer);

                        // Skip layers with neither features nor raster data
                        if (!hasFeatures && !hasRaster) return null;

                        return (
                            <div key={`${layer.groupLayerTitle}-${layer.layerTitle}-${layerIdx}`}>
                                {/* Layer header — yellow swatch only on COG items, matching the on-map pixel highlight. */}
                                <div className="text-base font-bold text-primary mb-2 px-1 flex items-center gap-2">
                                    {layer.sourceKind === 'cog' && (
                                        <span
                                            aria-hidden
                                            title="Sampled COG pixel"
                                            className="inline-block h-2.5 w-2.5 rounded-sm border border-black/30"
                                            style={{ backgroundColor: HIGHLIGHT_COLORS.cog }}
                                        />
                                    )}
                                    <span><span className="uppercase tracking-wide">Layer:</span> <span className="capitalize">{layer.layerTitle || layer.groupLayerTitle}</span></span>
                                </div>
                                {layerHeaderExtras?.(layer)}
                                {/* Features or raster-only content */}
                                <div className="space-y-2">
                                    {hasFeatures ? (
                                        <PaginatedFeatureList
                                            layer={layer}
                                            buttons={buttons}
                                            handleZoomToFeature={handleZoomToFeature}
                                            bulkRelatedData={relatedDataByLayer.get(layer)}
                                            relatedLoading={layer.relatedTables?.length ? relatedLoading : false}
                                            featureTopExtras={featureTopExtras}
                                            featureExtras={featureExtras}
                                            activeFeatures={activeFeatures}
                                            onSelect={handleSelect}
                                        />
                                    ) : hasRaster ? (
                                        <RasterOnlyCard layer={layer} clickPoint={clickPoint} onZoomToPixel={handleZoomToPixel} />
                                    ) : null}
                                </div>
                            </div>
                        );
                    })
                ) : selectedLayer ? (
                    <div className="space-y-2">
                        {layerHeaderExtras?.(selectedLayer)}
                        {selectedLayer.features.length > 0 ? (
                            <PaginatedFeatureList
                                layer={selectedLayer}
                                buttons={buttons}
                                handleZoomToFeature={handleZoomToFeature}
                                bulkRelatedData={relatedDataByLayer.get(selectedLayer)}
                                relatedLoading={selectedLayer.relatedTables?.length ? relatedLoading : false}
                                featureTopExtras={featureTopExtras}
                                featureExtras={featureExtras}
                                activeFeatures={activeFeatures}
                                onSelect={handleSelect}
                            />
                        ) : hasRasterData(selectedLayer) ? (
                            <RasterOnlyCard layer={selectedLayer} clickPoint={clickPoint} onZoomToPixel={handleZoomToPixel} />
                        ) : null}
                    </div>
                ) : null}
            </div>
        </div>
    )
}

const MemoContent = memo(PopupContentWithPaginationInner);

// A new set of layers remounts the content, so its pagination starts over.
const contentKey = (layers: LayerContentProps[]) => layers.map((l) => `${l.groupLayerTitle}-${l.layerTitle}`).join('|');

export function PopupContentWithPagination(props: PopupContentWithPaginationProps) {
    return <MemoContent key={contentKey(props.layerContent)} {...props} />;
}