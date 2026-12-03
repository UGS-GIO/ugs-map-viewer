import { describe, it, expect } from 'vitest'
import { filterSchemaForItem } from '../stac-filter-schema'

const resolve = async () => 'x.parquet'
const item = (columns: Array<{ name: string; type?: string; [key: string]: unknown }>) => ({
    id: 'hazards_x',
    properties: {},
    assets: { data: { href: 'x.parquet', 'table:columns': columns } },
})

describe('filterSchemaForItem', () => {
    it('builds fields from opted-in columns, kind from column type', () => {
        const schema = filterSchemaForItem(item([
            { name: 'id', type: 'string' },
            { name: 'unit', type: 'string', description: 'Map unit', 'ugs:filter': true },
            { name: 'depth', type: 'double', 'ugs:filter': true },
            { name: 'mapped', type: 'boolean', 'ugs:filter': true },
        ]), 'Layer X', resolve)
        expect(schema?.recordKey).toBe('Layer X')
        expect(schema?.stacItemId).toBe('hazards_x')
        expect(schema?.fields).toEqual([
            { kind: 'multiSelect', field: 'unit', label: 'Map unit', optionSort: 'alphabetical' },
            { kind: 'range', field: 'depth', label: 'depth' },
            { kind: 'boolean', field: 'mapped', label: 'mapped' },
        ])
    })

    it('returns undefined when no column opts in', () => {
        expect(filterSchemaForItem(item([{ name: 'unit', type: 'string' }]), 'Layer X', resolve)).toBeUndefined()
    })
})
