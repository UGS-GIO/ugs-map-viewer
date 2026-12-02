import { useCallback, useId, useState } from 'react';
import { LegendSwatch } from '@/components/maps/legend-swatch-grid';
import { LEGEND_ROW_CLASS } from '@/lib/legend/legend-layout';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { DualRangeSlider } from '@/components/ui/dual-range-slider';
import { MultiSelectCombobox } from '@/components/sidebar/filter/multi-select-combobox';
import { BooleanFilter } from '@/components/sidebar/filter/boolean-filter';
import { useLayerFilter } from '@/hooks/use-layer-filter';
import { useDistinctFieldOptions } from '@/hooks/use-distinct-field-options';
import { useFieldRangeExtent } from '@/hooks/use-field-range-extent';
import type {
    FilterSchema,
    FilterFieldKind,
    FilterState,
    FilterFieldValue,
} from '@/lib/filter/types';

/** Label → legal id. Escapes rather than collapses: "Oil Gas" and "Oil & Gas" need distinct ids. */
export const optionId = (label: string) =>
    label.replace(/[^a-z0-9]/gi, char => `_${char.charCodeAt(0).toString(16).padStart(4, '0')}`);

/* ─── Field renderers ──────────────────────────────────────────────────── */

interface FieldProps<K extends FilterFieldKind = FilterFieldKind> {
    schema: FilterSchema;
    state: FilterState;
    field: K;
    onChange: (value: FilterFieldValue) => void;
}

function MultiSelectGrid({ schema, state, field, onChange }: FieldProps<Extract<FilterFieldKind, { kind: 'multiSelect' | 'containsAny' }>>) {
    const { data, isLoading } = useDistinctFieldOptions({
        schema,
        state,
        field,
        splitCommaDelimited: field.kind === 'containsAny',
    });
    const options = data?.options ?? [];
    const counts = data?.counts ?? {};
    const v = state[field.field];
    const selected = v && (v.kind === 'multiSelect' || v.kind === 'containsAny') ? v.values : [];
    const filtered = field.optionLabelFilter ? options.filter(field.optionLabelFilter) : options;
    const displayOptions = field.optionSort === 'alphabetical'
        ? [...filtered].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true }))
        : filtered;

    const optionIdPrefix = useId();

    const toggle = (label: string, checked: boolean) => {
        const next = new Set(selected);
        if (checked) next.add(label); else next.delete(label);
        onChange({ kind: field.kind, values: Array.from(next) });
    };

    if (isLoading) return <p className="text-sm text-muted-foreground">Loading...</p>;

    return (
        <div>
            <Label className="text-sm font-medium text-muted-foreground mb-2 block">{field.label}</Label>
            <div className="grid grid-cols-2 gap-2">
                {displayOptions.map(label => (
                    <div key={label} className={LEGEND_ROW_CLASS}>
                        <Checkbox
                            id={`${optionIdPrefix}-${optionId(label)}`}
                            checked={selected.includes(label)}
                            onCheckedChange={checked => toggle(label, checked === true)}
                        />
                        {field.optionSwatches?.[label] && (
                            <LegendSwatch color={field.optionSwatches[label]} stroke={field.optionStrokes?.[label]} />
                        )}
                        <Label htmlFor={`${optionIdPrefix}-${optionId(label)}`} className="text-sm cursor-pointer">
                            {label}
                            {counts[label] != null && (
                                <span className="ml-1 text-muted-foreground">({counts[label].toLocaleString()})</span>
                            )}
                        </Label>
                    </div>
                ))}
            </div>
        </div>
    );
}

function MultiSelectComboboxField({ schema, state, field, onChange }: FieldProps<Extract<FilterFieldKind, { kind: 'multiSelect' | 'containsAny' }>>) {
    const { data, isLoading } = useDistinctFieldOptions({
        schema,
        state,
        field,
        splitCommaDelimited: field.kind === 'containsAny',
    });
    const rawOptions = data?.options ?? [];
    const filtered = field.optionLabelFilter ? rawOptions.filter(field.optionLabelFilter) : rawOptions;
    const options = field.optionSort === 'alphabetical'
        ? [...filtered].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true }))
        : filtered;
    const counts = data?.counts ?? {};
    const value = state[field.field];
    const selected = value && (value.kind === 'multiSelect' || value.kind === 'containsAny') ? value.values : [];

    return (
        <MultiSelectCombobox
            label={field.label}
            placeholder={field.placeholder ?? `Select ${field.label.toLowerCase()}...`}
            options={options}
            counts={counts}
            isLoading={isLoading}
            selected={selected}
            onChange={(values) => onChange({ kind: field.kind, values })}
        />
    );
}

function RangeField({ schema, state, field, onChange }: FieldProps<Extract<FilterFieldKind, { kind: 'range' }>>) {
    const { data: extent } = useFieldRangeExtent({ schema, field });
    const rangeMin = extent?.min ?? 0;
    const rangeMax = extent?.max ?? 0;
    const step = field.step ?? 1;
    const v = state[field.field];
    const currentMin = v?.kind === 'range' ? v.min : null;
    const currentMax = v?.kind === 'range' ? v.max : null;

    const [dragValue, setDragValue] = useState<[number, number] | null>(null);
    const display = dragValue ?? [currentMin ?? rangeMin, currentMax ?? rangeMax];

    return (
        <div>
            <Label className="text-sm font-medium text-muted-foreground mb-2 block">
                {field.label}{field.units ? ` (${field.units})` : ''}
            </Label>
            <DualRangeSlider
                value={display}
                min={rangeMin}
                max={rangeMax}
                step={step}
                onValueChange={([min, max]) => setDragValue([min, max])}
                onValueCommit={([min, max]) => {
                    setDragValue(null);
                    onChange({
                        kind: 'range',
                        min: min > rangeMin ? min : null,
                        max: max < rangeMax ? max : null,
                    });
                }}
                className="mb-2"
            />
            <div className="flex justify-between text-xs text-muted-foreground">
                <span>{display[0].toLocaleString()}{field.units ? ` ${field.units}` : ''}</span>
                <span>{display[1].toLocaleString()}{field.units ? ` ${field.units}` : ''}</span>
            </div>
            {field.nullExcludedNote && (currentMin != null || currentMax != null) && (
                <p className="mt-2 text-xs text-muted-foreground">{field.nullExcludedNote}</p>
            )}
        </div>
    );
}

function BooleanField({ state, field, onChange }: FieldProps<Extract<FilterFieldKind, { kind: 'boolean' }>>) {
    const v = state[field.field];
    const value = v?.kind === 'boolean' ? v.value : 'all';
    return (
        <BooleanFilter
            label={field.label}
            value={value}
            onChange={(next) => onChange({ kind: 'boolean', value: next })}
            disabled={!!field.disabled}
            disabledMessage={field.disabled?.message}
        />
    );
}

/* ─── Panel ────────────────────────────────────────────────────────────── */

export interface LayerFilterPanelProps {
    schema: FilterSchema;
    /** Card title; default "Filters". */
    title?: string;
    /**
     * Field names to keep in state/CQL but NOT render here (e.g. symbology
     * fields surfaced in an interactive legend instead). Uses the full schema so
     * round-tripped CQL preserves these fields — they're only hidden visually.
     */
    hideFields?: string[];
}

export function LayerFilterPanel({ schema, hideFields }: LayerFilterPanelProps) {
    const mgr = useLayerFilter(schema);

    const onFieldChange = useCallback((fieldName: string, value: FilterFieldValue) => {
        mgr.setField(fieldName, value);
    }, [mgr]);

    return (
        <div className="space-y-4">
            {schema.fields.filter(field => !hideFields?.includes(field.field)).map(field => {
                const key = field.field;
                const onChange = (v: FilterFieldValue) => onFieldChange(key, v);
                switch (field.kind) {
                    case 'multiSelect':
                        // Fields with swatch config render inline grid; others use combobox.
                        return field.optionSwatches
                            ? <MultiSelectGrid key={key} schema={schema} state={mgr.state} field={field} onChange={onChange} />
                            : <MultiSelectComboboxField key={key} schema={schema} state={mgr.state} field={field} onChange={onChange} />;
                    case 'containsAny':
                        // Swatched containsAny fields render as a checkbox grid (mirrors
                        // multiSelect); others use the combobox.
                        return field.optionSwatches
                            ? <MultiSelectGrid key={key} schema={schema} state={mgr.state} field={field} onChange={onChange} />
                            : <MultiSelectComboboxField key={key} schema={schema} state={mgr.state} field={field} onChange={onChange} />;
                    case 'range':
                        return <RangeField key={key} schema={schema} state={mgr.state} field={field} onChange={onChange} />;
                    case 'boolean':
                        return <BooleanField key={key} schema={schema} state={mgr.state} field={field} onChange={onChange} />;
                }
            })}
        </div>
    );
}

export { useLayerFilter };
