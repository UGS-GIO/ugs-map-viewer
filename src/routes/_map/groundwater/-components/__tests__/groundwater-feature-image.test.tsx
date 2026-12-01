// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { GroundwaterFeatureImage, getGroundwaterImageUrl } from '../groundwater-feature-image';
import { GROUNDWATER_PHOTO_BASE_URL } from '@/lib/constants';
import type { ExtendedFeature } from '@/components/maps/popups/types';

// React test environment flag
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function renderComponent(ui: React.ReactNode) {
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    act(() => root.render(ui));
    return {
        container,
        unmount: () => {
            act(() => root.unmount());
            container.remove();
        },
    };
}

afterEach(() => {
    document.body.innerHTML = '';
});

describe('getGroundwaterImageUrl', () => {
    it('returns null for empty, null, or non-string inputs', () => {
        expect(getGroundwaterImageUrl(null)).toBeNull();
        expect(getGroundwaterImageUrl(undefined)).toBeNull();
        expect(getGroundwaterImageUrl('')).toBeNull();
        expect(getGroundwaterImageUrl('   ')).toBeNull();
        expect(getGroundwaterImageUrl(123)).toBeNull();
    });

    it('returns absolute URL unchanged if already an http(s) URL', () => {
        const url = 'https://maps-assets.geology.utah.gov/groundwater/photos/well1.jpg';
        expect(getGroundwaterImageUrl(url)).toBe(url);
    });

    it('constructs Firebase Storage URL for relative filenames', () => {
        const filename = 'SunsetDr_B-107small.jpg';
        const expected = `${GROUNDWATER_PHOTO_BASE_URL}/${encodeURIComponent('images/' + filename)}?alt=media`;
        expect(getGroundwaterImageUrl(filename)).toBe(expected);
    });

    it('handles paths that already include the images/ prefix', () => {
        const path = 'images/Snake Valley images/Site 02 photo.jpg';
        const expected = `${GROUNDWATER_PHOTO_BASE_URL}/${encodeURIComponent(path)}?alt=media`;
        expect(getGroundwaterImageUrl(path)).toBe(expected);
    });

    it('handles paths with leading slash', () => {
        const path = '/wetlands/P1097.JPG';
        const expected = `${GROUNDWATER_PHOTO_BASE_URL}/${encodeURIComponent('images/wetlands/P1097.JPG')}?alt=media`;
        expect(getGroundwaterImageUrl(path)).toBe(expected);
    });
});

describe('GroundwaterFeatureImage component', () => {
    it('renders fallback placeholder when monitoring location has no imagepath', () => {
        const feature: ExtendedFeature = {
            type: 'Feature',
            namespace: 'Well & Spring Locations',
            geometry: { type: 'Point', coordinates: [-112, 40] },
            properties: {
                locationid: '123',
                locationname: 'Test Location',
            },
        };

        const { container } = renderComponent(<GroundwaterFeatureImage feature={feature} />);
        const img = container.querySelector('img');
        expect(img).toBeDefined();
        expect(img?.getAttribute('src')).toBe(
            `${GROUNDWATER_PHOTO_BASE_URL}/${encodeURIComponent('images/no-image-available-new.png')}?alt=media`
        );
    });

    it('renders null when non-monitoring location (e.g. site area) has no imagepath', () => {
        const feature: ExtendedFeature = {
            type: 'Feature',
            namespace: 'Site Areas',
            geometry: { type: 'Point', coordinates: [-112, 40] },
            properties: {
                siteid: 12,
                name: 'Study Area 12',
            },
        };

        const { container } = renderComponent(<GroundwaterFeatureImage feature={feature} />);
        expect(container.innerHTML).toBe('');
    });

    it('renders image element when feature has imagepath', () => {
        const feature: ExtendedFeature = {
            type: 'Feature',
            namespace: 'Well & Spring Locations',
            geometry: { type: 'Point', coordinates: [-112, 40] },
            properties: {
                locationid: '123',
                locationname: 'Well P1097',
                imagepath: 'wetlands/P1097.JPG',
            },
        };

        const { container } = renderComponent(<GroundwaterFeatureImage feature={feature} />);
        const img = container.querySelector('img');
        expect(img).toBeDefined();
        expect(img?.getAttribute('src')).toBe(
            `${GROUNDWATER_PHOTO_BASE_URL}/${encodeURIComponent('images/wetlands/P1097.JPG')}?alt=media`
        );
        expect(img?.getAttribute('alt')).toBe('Well P1097');
    });

    it('falls back to placeholder when photo encounters error', () => {
        const feature: ExtendedFeature = {
            type: 'Feature',
            namespace: 'Well & Spring Locations',
            geometry: { type: 'Point', coordinates: [-112, 40] },
            properties: {
                locationid: '123',
                locationname: 'Broken Well',
                imagepath: 'nonexistent.jpg',
            },
        };

        const { container } = renderComponent(<GroundwaterFeatureImage feature={feature} />);
        const img = container.querySelector('img');
        expect(img).toBeDefined();

        act(() => {
            img?.dispatchEvent(new Event('error'));
        });

        // After initial photo error, it falls back to the placeholder image
        const fallbackImg = container.querySelector('img');
        expect(fallbackImg?.getAttribute('src')).toBe(
            `${GROUNDWATER_PHOTO_BASE_URL}/${encodeURIComponent('images/no-image-available-new.png')}?alt=media`
        );
    });
});
