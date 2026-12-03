/**
 * Filter state for the /review-stac page: per-layer field values, keyed by layer title. Lives in the
 * shared `filters` URL record (JSON per layer title, same slot hazards-review's displacement filters use),
 * so it survives reloads and is shareable. Nothing STAC-specific.
 */
import { useCallback, useMemo } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { z } from 'zod';
import type { FieldValue, FilterValues } from '@/lib/map/layer-filters';

const filterValuesSchema = z.record(z.string(), z.union([z.tuple([z.number(), z.number()]), z.array(z.string())]));

// Entries that aren't field values (another filter format sharing the record) parse to undefined.
function parseFilterValues(raw: string | undefined): FilterValues | undefined {
  if (!raw) return undefined;
  try {
    const parsed = filterValuesSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

export function useReviewFilters(): {
  values: Record<string, FilterValues>; // layerTitle -> { field -> value }
  setFieldValue: (layerTitle: string, field: string, value: FieldValue | undefined) => void;
} {
  const navigate = useNavigate();
  const filters = useSearch({ from: '/_map', select: (s) => s.filters });

  const values = useMemo(() => {
    const out: Record<string, FilterValues> = {};
    for (const [title, raw] of Object.entries(filters ?? {})) {
      const parsed = parseFilterValues(raw);
      if (parsed) out[title] = parsed;
    }
    return out;
  }, [filters]);

  const setFieldValue = useCallback((layerTitle: string, field: string, value: FieldValue | undefined) => {
    navigate({
      to: '.',
      replace: true,
      search: (prev) => {
        const nextFilters = { ...(prev.filters ?? {}) };
        const layer: FilterValues = { ...(parseFilterValues(nextFilters[layerTitle]) ?? {}) };
        if (value == null) delete layer[field];
        else layer[field] = value;
        if (Object.keys(layer).length > 0) nextFilters[layerTitle] = JSON.stringify(layer);
        else delete nextFilters[layerTitle];
        return { ...prev, filters: Object.keys(nextFilters).length > 0 ? nextFilters : undefined };
      },
    });
  }, [navigate]);

  return { values, setFieldValue };
}
