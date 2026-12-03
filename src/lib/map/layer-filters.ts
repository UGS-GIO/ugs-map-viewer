/**
 * Layer-level vector filters — transferable across auto-discovered (/review-stac) and config-based apps.
 *
 * A layer declares `filterFields` (on PMTilesLayerProps). The generic <LayerFilters> UI reads them,
 * `buildFilterExpression` turns the user's values into a MapLibre FilterSpecification, and that goes into
 * GenericMapContainer's `vectorLayerFilters` (keyed by layer title) → applied via setFilter. None of it
 * is /review-stac-specific: a config-based layer just puts `filterFields` on its own config instead of
 * getting them from the registry below.
 */
import type { ExpressionSpecification, FilterSpecification } from 'maplibre-gl';
import { z } from 'zod';
import type { FilterFieldSpec } from '@/lib/types/mapping-types';
import type { StacItem } from '@/lib/map/stac/stac-layer';

// Auto-discovery registry: filter declarations by STAC item id. This is the config surface for the STAC
// routes (a config-based app declares filterFields directly on its layer config instead). Prototype:
// displacement contours. Enum values / range bounds are tuned here.
const FILTER_REGISTRY: Record<string, FilterFieldSpec[]> = {
  // Displacement's `type` is a symbology-driving single-select: it picks the active type (so the catalog's
  // one displacement item stays ONE layer, not three) AND switches the render. Year/basin/quality/threshold
  // + charts live in the bespoke displacement panel plug-in — InSAR-specific, layered on this generic field.
  hazards_displacement_contours: [
    {
      field: 'type',
      label: 'Displacement type',
      kind: 'enum',
      single: true,
      drivesSymbology: true,
      values: ['Cumulative', 'Yearly', 'Vertical Displacement Rate'],
      optionRenders: { 'Cumulative': 'cumulative', 'Yearly': 'yearly', 'Vertical Displacement Rate': 'velocity' },
      defaultValue: 'Cumulative',
    },
  ],
};

// Warehouse contract: filters come from the item's own `table:columns`. A column opts in with
// `ugs:filter` ('multi' | 'single'); string columns list options in `ugs:values`, numeric columns give
// bounds in STAC `statistics`. A render opts into type-switching with `ugs:when: { field, value }`.
// The warehouse fills values/statistics from the data at ingest, so only the opt-in is hand-authored.
const filterColumnSchema = z.object({
  name: z.string(),
  type: z.string().optional(),
  title: z.string().optional(),
  'ugs:filter': z.enum(['multi', 'single']),
  'ugs:values': z.array(z.string()).optional(),
  'ugs:default': z.string().optional(),
  statistics: z.object({ minimum: z.number(), maximum: z.number() }).optional(),
});
const columnsSchema = z.array(z.unknown());
const rendersSchema = z.record(z.string(), z.object({
  'ugs:when': z.object({ field: z.string(), value: z.string() }).optional(),
}));

type FilterColumn = z.infer<typeof filterColumnSchema>;

function columnToSpec(col: FilterColumn, optionRenders: Record<string, string>): FilterFieldSpec | undefined {
  const label = col.title ?? col.name;
  if (col['ugs:values']?.length) {
    const drives = Object.keys(optionRenders).length > 0;
    return {
      field: col.name, label, kind: 'enum', values: col['ugs:values'],
      single: col['ugs:filter'] === 'single' || drives,
      ...(drives ? { drivesSymbology: true, optionRenders } : {}),
      ...(col['ugs:default'] ? { defaultValue: col['ugs:default'] } : {}),
    };
  }
  if (col.statistics) {
    return { field: col.name, label, kind: 'number-range', min: col.statistics.minimum, max: col.statistics.maximum };
  }
  console.warn(`[layer-filters] Column ${col.name} has ugs:filter but no ugs:values or statistics`);
  return undefined;
}

/** Filter controls for a STAC item, derived from its annotated `table:columns`; else the viewer registry. */
export function filterFieldsForItem(item: Pick<StacItem, 'id' | 'properties' | 'assets'>): FilterFieldSpec[] | undefined {
  const sources = [item.properties['table:columns'], ...Object.values(item.assets ?? {}).map((a) => a['table:columns'])];
  const columns = sources.flatMap((src) => {
    const list = columnsSchema.safeParse(src);
    if (!list.success) return [];
    return list.data.flatMap((c) => {
      const parsed = filterColumnSchema.safeParse(c);
      return parsed.success ? [parsed.data] : [];
    });
  });
  if (columns.length === 0) return FILTER_REGISTRY[item.id];

  const renders = rendersSchema.safeParse(item.properties['ugs:renders'] ?? item.properties.renders);
  const whenEntries = renders.success ? Object.entries(renders.data) : [];
  const specs = columns.flatMap((col) => {
    const optionRenders: Record<string, string> = {};
    for (const [renderId, r] of whenEntries) {
      if (r['ugs:when']?.field === col.name) optionRenders[r['ugs:when'].value] = renderId;
    }
    const spec = columnToSpec(col, optionRenders);
    return spec ? [spec] : [];
  });
  return specs.length > 0 ? specs : FILTER_REGISTRY[item.id];
}

type EnumSpec = Extract<FilterFieldSpec, { kind: 'enum' }>;

/** Active value of a single-select enum field: explicit selection, else its default, else values[0]. */
export function activeEnumValue(spec: EnumSpec, values: FilterValues): string {
  const sel = enumSelection(values[spec.field]);
  return sel?.[0] ?? spec.defaultValue ?? spec.values[0];
}

/** renderId selected by a layer's symbology-driving enum field, if it has one. Generic: any layer whose
 *  filterFields include a `drivesSymbology` enum gets runtime symbology switching. */
export function resolveLayerSymbology(specs: FilterFieldSpec[], values: FilterValues): string | undefined {
  for (const spec of specs) {
    if (spec.kind === 'enum' && spec.drivesSymbology && spec.optionRenders) {
      const r = spec.optionRenders[activeEnumValue(spec, values)];
      if (r) return r;
    }
  }
  return undefined;
}

// Per-field values: enum -> selected string[]; range -> [min, max].
export type FieldValue = string[] | [number, number];
export type FilterValues = Record<string, FieldValue>;

export const isRangeValue = (v: FieldValue | undefined): v is [number, number] =>
  v !== undefined && v.length === 2 && typeof v[0] === 'number' && typeof v[1] === 'number';

export const enumSelection = (v: FieldValue | undefined): string[] | undefined =>
  v === undefined || isRangeValue(v) ? undefined : v;

/** Build a MapLibre filter from the specs + current values. undefined = no filter (show everything). */
export function buildFilterExpression(
  specs: FilterFieldSpec[],
  values: FilterValues,
): FilterSpecification | undefined {
  const clauses: ExpressionSpecification[] = [];
  for (const spec of specs) {
    if (spec.kind === 'enum' && spec.single) {
      // Single-select always constrains to exactly one value — the default applies even when untouched,
      // so the layer never renders every value at once while the control shows one.
      clauses.push(['==', ['coalesce', ['get', spec.field], ''], activeEnumValue(spec, values)]);
      continue;
    }
    const v = values[spec.field];
    if (v == null) continue;
    if (spec.kind === 'enum') {
      const sel = enumSelection(v);
      if (!sel) continue;
      // only constrain when a strict, non-empty subset is selected
      if (sel.length > 0 && sel.length < spec.values.length) {
        clauses.push(['match', ['coalesce', ['get', spec.field], ''], sel, true, false]);
      }
    } else {
      if (!isRangeValue(v)) continue;
      const [lo, hi] = v;
      const num: ExpressionSpecification = ['to-number', ['get', spec.field]];
      if (lo > spec.min) clauses.push(['>=', num, lo]);
      if (hi < spec.max) clauses.push(['<=', num, hi]);
    }
  }
  if (clauses.length === 0) return undefined;
  return ['all', ...clauses];
}
