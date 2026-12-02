import { describe, it, expect } from 'vitest';
import layersConfig, {
    monitoringLocationsWMSTitle,
    monitoringLocationsLayerName,
    siteAreasTitle,
    siteAreasLayerName,
    formatDate,
} from '../layers';
import type { WMSLayerProps } from '@/lib/types/mapping-types';

describe('groundwater layer configuration', () => {
    describe('formatDate helper', () => {
        it('formats valid ISO dates in UTC without local day shift', () => {
            expect(formatDate('2023-10-27')).toBe(new Date('2023-10-27').toLocaleDateString(undefined, { timeZone: 'UTC' }));
            expect(formatDate('2009-06-10T00:00:00')).toBe(new Date('2009-06-10T00:00:00Z').toLocaleDateString(undefined, { timeZone: 'UTC' }));
        });

        it('returns placeholder for null, undefined, or empty string', () => {
            expect(formatDate(null)).toBe('—');
            expect(formatDate(undefined)).toBe('—');
            expect(formatDate('')).toBe('—');
        });

        it('returns original string if value is not a valid date', () => {
            expect(formatDate('invalid-date')).toBe('invalid-date');
        });
    });

    it('contains both monitoring locations and site areas layers', () => {
        expect(layersConfig).toHaveLength(2);
        const titles = layersConfig.map(l => l.title);
        expect(titles).toContain(monitoringLocationsWMSTitle);
        expect(titles).toContain(siteAreasTitle);
    });

    describe('Well & Spring Locations layer', () => {
        const locationsLayer = layersConfig.find(
            (l): l is WMSLayerProps => l.type === 'wms' && l.title === monitoringLocationsWMSTitle
        );

        it('is configured as WMS with GeoServer groundwater workspace', () => {
            expect(locationsLayer).toBeDefined();
            const sublayer = locationsLayer?.sublayers?.[0];
            expect(sublayer?.name).toBe(`groundwater:${monitoringLocationsLayerName}`);
            expect(locationsLayer?.customLayerParameters?.cql_filter).toBe("display = '1'");
        });

        it('has popups and related tables configured', () => {
            const sublayer = locationsLayer?.sublayers?.[0];
            expect(sublayer?.popupEnabled).toBe(true);
            expect(sublayer?.queryable).toBe(true);
            expect(sublayer?.popupFields?.['Location Name']?.field).toBe('locationname');
            expect(sublayer?.popupFields?.['Location ID']?.field).toBe('locationid');

            const related = sublayer?.relatedTables;
            expect(related).toBeDefined();
            expect(related?.length).toBe(3);

            const lithology = related?.find(r => r.fieldLabel === 'Lithology');
            expect(lithology).toBeDefined();
            expect(lithology?.displayAs).toBe('table');
            expect(lithology?.targetField).toBe('locationid');
            expect(lithology?.matchingField).toBe('siteno');

            const notes = related?.find(r => r.fieldLabel === 'Field Notes');
            expect(notes).toBeDefined();
            expect(notes?.displayAs).toBe('outline');
            expect(notes?.targetField).toBe('altlocationid');
            expect(notes?.matchingField).toBe('typeid');
            const noteDateField = notes?.displayFields?.find(f => f.field === 'datetime');
            expect(noteDateField?.transform).toBe(formatDate);

            const waterLevels = related?.find(r => r.fieldLabel === 'Water Level Measurements');
            expect(waterLevels).toBeDefined();
            expect(waterLevels?.displayAs).toBe('table');
            expect(waterLevels?.targetField).toBe('altlocationid');
            expect(waterLevels?.matchingField).toBe('locationid');
            const readingDateField = waterLevels?.displayFields?.find(f => f.field === 'readingdate');
            expect(readingDateField?.transform).toBe(formatDate);

            const linkFields = sublayer?.linkFields;
            expect(linkFields).toBeDefined();
            expect(linkFields?.linkgeophysicallog).toBeDefined();
            expect(linkFields?.linklithologiclog).toBeDefined();
            expect(linkFields?.linkdevelopmentlog).toBeDefined();
            const geoRes = linkFields?.linkgeophysicallog?.transform?.('geophysical_logs/PW12-multi.pdf', {});
            expect(geoRes?.[0]?.href).toContain('groundwater/logs/geophysical_logs/PW12-multi.pdf');
        });
    });

    describe('Site Areas layer', () => {
        const siteAreasLayer = layersConfig.find(
            (l): l is WMSLayerProps => l.type === 'wms' && l.title === siteAreasTitle
        );

        it('is configured as WMS with GeoServer groundwater workspace', () => {
            expect(siteAreasLayer).toBeDefined();
            const sublayer = siteAreasLayer?.sublayers?.[0];
            expect(sublayer?.name).toBe(`groundwater:${siteAreasLayerName}`);
        });

        it('has popup fields, site notes, and link fields configured', () => {
            const sublayer = siteAreasLayer?.sublayers?.[0];
            expect(sublayer?.popupEnabled).toBe(true);
            expect(sublayer?.popupFields?.['Site Name']?.field).toBe('name');

            const linkFields = sublayer?.linkFields;
            expect(linkFields).toBeDefined();
            expect(linkFields?.linkadditionalinfo).toBeDefined();
            const addRes = linkFields?.linkadditionalinfo?.transform?.('geology.utah.gov/online/pi/pi-88.pdf', {});
            expect(addRes?.[0]?.href).toBe('https://geology.utah.gov/online/pi/pi-88.pdf');

            const notes = sublayer?.relatedTables?.find(r => r.fieldLabel === 'Site Notes');
            expect(notes).toBeDefined();
            expect(notes?.targetField).toBe('siteid');
            expect(notes?.matchingField).toBe('typeid');
            const siteDateField = notes?.displayFields?.find(f => f.field === 'datetime');
            expect(siteDateField?.transform).toBe(formatDate);
        });
    });
});
