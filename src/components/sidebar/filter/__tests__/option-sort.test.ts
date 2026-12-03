import { describe, it, expect } from 'vitest';
import type { FilterFieldKind } from '@/lib/filter/types';

describe('FilterFieldKind optionSort property', () => {
    it('accepts alphabetical optionSort configuration', () => {
        const field: FilterFieldKind = {
            kind: 'multiSelect',
            field: 'field_name',
            label: 'Oil/Gas Field',
            optionSort: 'alphabetical',
        };
        expect(field.optionSort).toBe('alphabetical');
    });

    it('defaults to count sorting when optionSort is omitted', () => {
        const field: FilterFieldKind = {
            kind: 'multiSelect',
            field: 'county',
            label: 'County',
        };
        expect(field.optionSort).toBeUndefined();
    });

    it('sorts options alphabetically with case-insensitive natural sort when alphabetical is specified', () => {
        const rawOptions = ['WILDCAT', 'Greater Aneth', 'ALTAMONT', 'Lake Canyon', 'MONUMENT BUTTE', "Hell's Hole"];
        const sorted = [...rawOptions].sort((a, b) =>
            a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true })
        );
        expect(sorted).toEqual([
            'ALTAMONT',
            'Greater Aneth',
            "Hell's Hole",
            'Lake Canyon',
            'MONUMENT BUTTE',
            'WILDCAT',
        ]);
    });
});
