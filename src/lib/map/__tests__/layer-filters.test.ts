import { describe, it, expect, vi } from 'vitest'
import { buildFilterExpression, filterFieldsForItem } from '../layer-filters'

const item = (id: string, columns: Array<{ name: string; type?: string; [key: string]: unknown }> = [], properties: Record<string, unknown> = {}) => ({
    id,
    properties,
    assets: { geoparquet: { href: 'x.parquet', 'table:columns': columns } },
})

describe('filterFieldsForItem', () => {
    it('derives enum and range controls from annotated table:columns', () => {
        const fields = filterFieldsForItem(item('x', [
            { name: 'id', type: 'string' },
            { name: 'unit', type: 'string', title: 'Unit', 'ugs:filter': 'multi', 'ugs:values': ['a', 'b'] },
            { name: 'depth', type: 'double', 'ugs:filter': 'multi', statistics: { minimum: 0, maximum: 10 } },
        ]))
        expect(fields).toEqual([
            { field: 'unit', label: 'Unit', kind: 'enum', values: ['a', 'b'], single: false },
            { field: 'depth', label: 'depth', kind: 'number-range', min: 0, max: 10 },
        ])
    })

    it('makes a column symbology-driving when renders declare ugs:when on it', () => {
        const fields = filterFieldsForItem(item(
            'x',
            [{ name: 'type', type: 'string', 'ugs:filter': 'single', 'ugs:values': ['Cumulative', 'Yearly'], 'ugs:default': 'Cumulative' }],
            { 'ugs:renders': {
                cumulative: { 'ugs:when': { field: 'type', value: 'Cumulative' } },
                yearly: { 'ugs:when': { field: 'type', value: 'Yearly' } },
            } },
        ))
        expect(fields?.[0]).toMatchObject({
            single: true, drivesSymbology: true, defaultValue: 'Cumulative',
            optionRenders: { Cumulative: 'cumulative', Yearly: 'yearly' },
        })
    })

    it('falls back to the registry when no column opts in', () => {
        expect(filterFieldsForItem(item('hazards_displacement_contours', [{ name: 'type', type: 'string' }]))?.[0]?.field).toBe('type')
    })

    it('skips an opted-in column with neither values nor statistics', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        expect(filterFieldsForItem(item('nothing_here', [{ name: 'x', 'ugs:filter': 'multi' }]))).toBeUndefined()
        expect(warn).toHaveBeenCalled()
        warn.mockRestore()
    })
})

describe('buildFilterExpression', () => {
    it('constrains an enum to the selected subset and a range to its bounds', () => {
        const expr = buildFilterExpression(
            [
                { field: 'kind', label: 'Kind', kind: 'enum', values: ['a', 'b', 'c'] },
                { field: 'depth', label: 'Depth', kind: 'number-range', min: 0, max: 10 },
            ],
            { kind: ['a'], depth: [2, 10] },
        )
        expect(expr).toEqual([
            'all',
            ['match', ['coalesce', ['get', 'kind'], ''], ['a'], true, false],
            ['>=', ['to-number', ['get', 'depth']], 2],
        ])
    })

    it('returns undefined when nothing constrains', () => {
        expect(buildFilterExpression([{ field: 'kind', label: 'Kind', kind: 'enum', values: ['a'] }], {})).toBeUndefined()
    })
})
