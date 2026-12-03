import { describe, it, expect, vi } from 'vitest'
import { buildFilterExpression, filterFieldsForItem } from '../layer-filters'

const item = (id: string, properties: Record<string, unknown> = {}) => ({ id, properties })

describe('filterFieldsForItem', () => {
    it('prefers the item\'s own ugs:filters', () => {
        const declared = [{ field: 'depth', label: 'Depth', kind: 'number-range', min: 0, max: 10 }]
        expect(filterFieldsForItem(item('hazards_displacement_contours', { 'ugs:filters': declared }))).toEqual(declared)
    })

    it('falls back to the registry when ugs:filters is invalid', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        const fields = filterFieldsForItem(item('hazards_displacement_contours', { 'ugs:filters': [{ kind: 'bogus' }] }))
        expect(fields?.[0]?.field).toBe('type')
        expect(warn).toHaveBeenCalled()
        warn.mockRestore()
    })

    it('returns undefined for an unregistered item without ugs:filters', () => {
        expect(filterFieldsForItem(item('nothing_here'))).toBeUndefined()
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
