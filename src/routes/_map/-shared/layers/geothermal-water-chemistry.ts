import type { PopupFieldsTableConfig } from '@/lib/types/mapping-types';

/** Shared Water Chemistry popup table for Geothermal Wells & Springs layers. */
export const geothermalWaterChemistryTable: PopupFieldsTableConfig[] = [
    {
        sectionLabel: 'Water Chemistry',
        labelHeader: 'Chemical',
        valueHeader: 'Measurement',
        fields: [
            { label: 'pH', config: { field: 'ph', type: 'string' } },
            { label: 'Sodium', config: { field: 'na', type: 'string' }, unit: 'mg/l' },
            { label: 'Potassium', config: { field: 'k', type: 'string' }, unit: 'mg/l' },
            { label: 'Calcium', config: { field: 'ca', type: 'string' }, unit: 'mg/l' },
            { label: 'Magnesium', config: { field: 'mg', type: 'string' }, unit: 'mg/l' },
            { label: 'Aluminum', config: { field: 'al', type: 'string' }, unit: 'mg/l' },
            { label: 'Iron', config: { field: 'fe', type: 'string' }, unit: 'mg/l' },
            { label: 'Silica', config: { field: 'sio2', type: 'string' }, unit: 'mg/l' },
            { label: 'Boron', config: { field: 'b', type: 'string' }, unit: 'mg/l' },
            { label: 'Lithium', config: { field: 'li', type: 'string' }, unit: 'mg/l' },
            { label: 'Bicarbonate', config: { field: 'hco3', type: 'string' }, unit: 'mg/l' },
            { label: 'Sulfate', config: { field: 'so4', type: 'string' }, unit: 'mg/l' },
            { label: 'Chlorine', config: { field: 'cl', type: 'string' }, unit: 'mg/l' },
            { label: 'Fluorine', config: { field: 'f', type: 'string' }, unit: 'mg/l' },
            { label: 'Arsenic', config: { field: 'as', type: 'string' }, unit: 'mg/l' },
            { label: 'TDS Measured', config: { field: 'tdsm', type: 'string' }, unit: 'mg/l' },
            { label: 'TDS Calculated', config: { field: 'tdsc', type: 'string' }, unit: 'mg/l' },
            { label: 'Cat/Anion Charge Balance', config: { field: 'chgbal', type: 'string' } },
        ],
    },
];
