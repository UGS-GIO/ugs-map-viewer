export const PROD_GEOSERVER_URL = 'https://ugs-geoserver-prod-flbcoqv7oa-uc.a.run.app/geoserver';
export const PROD_POSTGREST_URL = 'https://postgrest-seamlessgeolmap-734948684426.us-central1.run.app';
/**
 * Staging PostgREST endpoint for groundwater tables (ugs_ngwmn_lithology,
 * ugs_gw_notes, ugs_gw_manualdata) until ingested into the warehouse
 * (ugs-warehouse#703 / dataELT#770) and switched to STAC geoparquet assets.
 */
export const GROUNDWATER_POSTGREST_URL = 'https://ugs-koop-734948684426.us-west3.run.app';
/**
 * Groundwater monitoring assets base URL on maps-assets CDN.
 */
export const GROUNDWATER_ASSETS_BASE_URL = 'https://maps-assets.geology.utah.gov/groundwater';
export const GROUNDWATER_PHOTO_BASE_URL = `${GROUNDWATER_ASSETS_BASE_URL}/images`;
export const GROUNDWATER_LOGS_BASE_URL = `${GROUNDWATER_ASSETS_BASE_URL}/logs`;
export const HAZARDS_WORKSPACE = 'hazards';
export const ENERGY_MINERALS_WORKSPACE = 'energy_mineral';
export const GEN_GIS_WORKSPACE = 'gen_gis';
export const MAPPING_WORKSPACE = 'mapping';
export const GROUNDWATER_WORKSPACE = 'groundwater';
export const GEOCODE_PROXY_FUNCTION_URL = 'http://127.0.0.1:5001/ut-dnr-ugs-maps-dev/us-central1/geocodeProxy';
export const MASQUERADE_GEOCODER_URL = 'https://masquerade.ugrc.utah.gov/arcgis/rest/services/UtahLocator/GeocodeServer';
export const MAPS_ASSETS_CDN_URL = 'https://maps-assets.geology.utah.gov';
/** UCRC core photo CDN. In dev, swapped to a Vite proxy path so cross-origin fetches work without prod CORS. */
export const UCRC_ASSETS_CDN_URL = import.meta.env.DEV
    ? '/ucrc-assets'
    : 'https://ucrc-assets.geology.utah.gov';

/**
 * Build a CDN URL for a layer's GeoParquet file. Layers follow the convention
 * `parquet/{name}/{name}.parquet` — pass `name` (the table/layer stem) once.
 */
export const parquetUrl = (name: string) => `${MAPS_ASSETS_CDN_URL}/parquet/${name}/${name}.parquet`;

/** Routes serving unmodified source data — no downloads. Matches their `disableExport`. */
export const EXPORT_DISABLED_PAGES: readonly string[] = ['hazards'];

// Constants for symbol generation
export const SYMBOL_CONSTANTS = {
    SVG_WIDTH: 32,
    SVG_HEIGHT: 20,
    LINE_Y_CENTER: 10,
    LINE_START_X: 2,
    LINE_END_X: 30,
    MIN_LINE_WIDTH: 2,
    LINE_WIDTH_ENHANCEMENT: 1,
    TRIANGLE_HEIGHT: 6,
    TRIANGLE_COUNT: 4,
    PATTERN_TILE_SIZE: 8,
    POINT_TO_PIXEL_RATIO: 4 / 3,
    IMAGE_SCALING_RATIO: 5 / 4,
    MAX_POINT_SIZE: 17,
    DEFAULT_POINT_SIZE: 16
} as const;

export interface LayerFetchConfig {
    tableName: string;
    acceptProfile: string;
}

export const layerFetchConfigs: Record<string, LayerFetchConfig[]> = {
    'hazards': [{
        tableName: 'hazlayerinfo',
        acceptProfile: 'hazards'
    }],
    'hazards-review': [
        {
            tableName: 'hazlayerinfo',
            acceptProfile: 'hazards'
        },
        {
            tableName: 'hazlayerreviewinfo',
            acceptProfile: 'hazards'
        }
    ],
    'carbonstorage': [{
        tableName: 'ccuslayerinfo',
        acceptProfile: 'emp'
    }],
    'subsurface': [{
        tableName: 'ucrclayerinfo',
        acceptProfile: 'emp'
    }],
    'geophysics': [{
        tableName: 'geophysicslayerinfo',
        acceptProfile: 'emp'
    }],
};

export const POPUP_TITLES: Record<string, string> = {
    hazards: 'Hazards in your area',
    'hazards-review': 'Hazards in your area',
    minerals: 'Mineral Resources',
    wetlands: 'Wetlands',
    wetlandplants: 'Wetland Plants',
    geophysics: 'Geophysical Features',
    carbonstorage: 'CCS Information',
    groundwater: 'Groundwater Monitoring',
}

export const getLayerFetchConfig = (page: string | null): LayerFetchConfig[] | null => {
    if (!page) return null;
    return layerFetchConfigs[page] || layerFetchConfigs['default'] || null;
};