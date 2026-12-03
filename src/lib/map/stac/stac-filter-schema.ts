/**
 * FilterSchema for a STAC item, from its own `table:columns`. A column opts in with `"ugs:filter": true`;
 * the control kind follows the column type, and options/extents come from the item's geoparquet like any
 * other stacItemId schema. Nothing to hand-author per layer beyond the opt-in.
 */
import { z } from 'zod';
import type { FilterFieldKind, FilterSchema } from '@/lib/filter/types';
import type { StacItem } from '@/lib/map/stac/stac-layer';

const filterColumnSchema = z.object({
  name: z.string(),
  type: z.string().optional(),
  description: z.string().optional(),
  'ugs:filter': z.literal(true),
});
type FilterColumn = z.infer<typeof filterColumnSchema>;

const NUMERIC = /^(u?int\d*|integer|float\d*|double|decimal|number|bigint)$/i;

function fieldFor(col: FilterColumn): FilterFieldKind {
  const label = col.description ?? col.name;
  if (col.type && /^bool/i.test(col.type)) return { kind: 'boolean', field: col.name, label };
  if (col.type && NUMERIC.test(col.type)) return { kind: 'range', field: col.name, label };
  return { kind: 'multiSelect', field: col.name, label, optionSort: 'alphabetical' };
}

export function filterSchemaForItem(
  item: Pick<StacItem, 'id' | 'properties' | 'assets'>,
  recordKey: string,
  resolveParquetUrl: () => Promise<string | undefined>,
): FilterSchema | undefined {
  const sources: unknown[] = [item.properties['table:columns'], ...Object.values(item.assets ?? {}).map((a) => a['table:columns'])];
  const seen = new Set<string>();
  const fields = sources.flatMap((src) => (Array.isArray(src) ? src : [])).flatMap((c) => {
    const parsed = filterColumnSchema.safeParse(c);
    if (!parsed.success || seen.has(parsed.data.name)) return [];
    seen.add(parsed.data.name);
    return [fieldFor(parsed.data)];
  });
  if (fields.length === 0) return undefined;
  return { recordKey, stacItemId: item.id, resolveParquetUrl, fields };
}
