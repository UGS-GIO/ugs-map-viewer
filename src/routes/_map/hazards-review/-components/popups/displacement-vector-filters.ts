/**
 * MapLibre-expression twin of useDisplacementLayerFilters (which builds GeoServer CQL), for the
 * /review-stac vector displacement layer: `type == X` plus the reviewer's year / threshold / basin /
 * data-quality filters for that type.
 */
import { useMemo } from 'react'
import type { ExpressionSpecification } from 'maplibre-gl'
import { isChartedType, type DisplacementType } from './displacement-layers'
import { useDisplacementFilters, useEffectiveThresholdsIn } from './displacement-filter-context'
import { useDisplacementLatestYearByType } from './use-displacement-queries'

export function useDisplacementVectorFilter(type: DisplacementType): ExpressionSpecification {
    const { yearOverridesByType, basinsByType, excludedDataQualsByType } = useDisplacementFilters()
    const effective = useEffectiveThresholdsIn()
    const { byType: latestByType } = useDisplacementLatestYearByType()
    return useMemo(() => {
        const clauses: ExpressionSpecification[] = [['==', ['get', 'type'], type]]
        const year = yearOverridesByType[type] ?? latestByType[type] ?? null
        // `year` holds the window's closing year for every type — same clause as the cql twin.
        if (year) clauses.push(['==', ['to-string', ['get', 'year']], String(year)])
        if (isChartedType(type) && effective[type] > 0) {
            const t = effective[type]
            const v: ExpressionSpecification = ['to-number', ['get', 'value_inches']]
            clauses.push(['any', ['>=', v, t], ['<=', v, -t]])
        }
        const basins = basinsByType[type]
        if (basins.size > 0) clauses.push(['match', ['get', 'location'], Array.from(basins), true, false])
        const excluded = excludedDataQualsByType[type]
        // data_qual NOT IN (excluded) — keep unknown/future categories visible.
        if (excluded.size > 0) clauses.push(['!', ['match', ['coalesce', ['get', 'data_qual'], ''], Array.from(excluded), true, false]])
        return ['all', ...clauses]
    }, [type, yearOverridesByType, latestByType, effective, basinsByType, excludedDataQualsByType])
}
