// Centralized Recharts entrypoint.
//
// Production builds previously split Recharts' ESM graph across route/vendor
// chunks, which exposed a TDZ/circular-initialization bug in minified output
// (`Cannot access 'A' before initialization`). Importing Recharts' CommonJS
// bundle here creates one stable boundary and avoids the broken ESM inter-chunk
// initialization order seen in production previews.
import * as Recharts from 'recharts/lib';
import type * as React from 'react';
import type { NameType, ValueType } from 'recharts/types/component/DefaultTooltipContent';
import type {
  LegendProps,
  LegendPayload,
  TooltipContentProps,
  TooltipPayload,
  TooltipPayloadEntry,
} from 'recharts';

export const Area = Recharts.Area;
export const AreaChart = Recharts.AreaChart;
export const Bar = Recharts.Bar;
export const BarChart = Recharts.BarChart;
export const CartesianGrid = Recharts.CartesianGrid;
export const Cell = Recharts.Cell;
export const ComposedChart = Recharts.ComposedChart;
export const Legend = Recharts.Legend;
export const Line = Recharts.Line;
export const LineChart = Recharts.LineChart;
export const Pie = Recharts.Pie;
export const PieChart = Recharts.PieChart;
export const PolarAngleAxis = Recharts.PolarAngleAxis;
export const PolarGrid = Recharts.PolarGrid;
export const PolarRadiusAxis = Recharts.PolarRadiusAxis;
export const Radar = Recharts.Radar;
export const RadarChart = Recharts.RadarChart;
export const ReferenceLine = Recharts.ReferenceLine;
export const ResponsiveContainer = Recharts.ResponsiveContainer;
export const Tooltip = Recharts.Tooltip;
export const XAxis = Recharts.XAxis;
export const YAxis = Recharts.YAxis;

export type {
  LegendProps,
  LegendPayload,
  NameType,
  TooltipContentProps,
  TooltipPayload,
  TooltipPayloadEntry,
  ValueType,
};
export type TooltipProps<TValue extends ValueType, TName extends NameType> =
  Recharts.TooltipProps<TValue, TName>;

/**
 * Recharts v3 expanded the tooltip formatter contract: `value` is a `ValueType`
 * (string | number | array) and the callback receives five required arguments.
 * `asNumber` narrows the value back to `number` for formatting.
 */
export function asNumber(value: ValueType | undefined): number {
  if (Array.isArray(value)) return Number(value[0] ?? 0);
  return typeof value === 'number' ? value : Number(value ?? 0);
}

type LegacyFormatterResult = React.ReactNode | [React.ReactNode, React.ReactNode];

/**
 * Adapts a Recharts v2-style formatter (1–2 parameters) to the Recharts v3
 * `Formatter` signature, which requires all five parameters.
 */
export function tooltipFormatter<TValue extends ValueType = ValueType, TName extends NameType = NameType>(
  fn: (value: TValue, name: TName) => LegacyFormatterResult,
) {
  return (
    value: TValue,
    name: TName,
    _item: unknown,
    _index: number,
    _payload: unknown,
  ): LegacyFormatterResult => fn(value, name);
}
