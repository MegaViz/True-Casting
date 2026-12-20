"use client";

/**
 * Minimal accessible bar chart (SVG, no chart library) for daily series.
 * Bars use the brand token; a visually hidden table carries the values.
 */
import { useId } from "react";

export interface BarDatum {
  label: string;
  value: number;
}

export function BarChart({
  data,
  format = (v) => v.toLocaleString("en-IN"),
  height = 165,
  title,
}: {
  data: BarDatum[];
  format?: (value: number) => string;
  height?: number;
  title: string;
}) {
  const id = useId();
  const max = Math.max(1, ...data.map((d) => d.value));
  const width = Math.max(320, data.length * 18);
  const chartHeight = height - 24;
  const barWidth = Math.max(4, width / Math.max(1, data.length) - 4);
  const labelEvery = Math.ceil(data.length / 8);

  return (
    <figure className="space-y-2" aria-labelledby={`${id}-title`}>
      <figcaption
        id={`${id}-title`}
        className="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
      >
        {title}
      </figcaption>
      <div className="overflow-x-auto">
        <svg
          role="img"
          aria-labelledby={`${id}-title`}
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full min-w-[320px]"
        >
          {[0.25, 0.5, 0.75].map((ratio) => (
            <line
              key={ratio}
              x1={0}
              x2={width}
              y1={chartHeight - ratio * (chartHeight - 10)}
              y2={chartHeight - ratio * (chartHeight - 10)}
              className="stroke-border/50"
              strokeDasharray="3 3"
              strokeWidth={1}
            />
          ))}
          <line
            x1={0}
            x2={width}
            y1={chartHeight}
            y2={chartHeight}
            className="stroke-border"
            strokeWidth={1}
          />
          {data.map((d, index) => {
            const barHeight = Math.max(
              d.value > 0 ? 3 : 0,
              (d.value / max) * (chartHeight - 10),
            );
            const x = index * (width / data.length) + 2;
            return (
              <g key={d.label} className="group">
                <rect
                  x={x}
                  y={chartHeight - barHeight}
                  width={barWidth}
                  height={barHeight}
                  rx={2.5}
                  className="fill-brand/80 transition-colors group-hover:fill-brand"
                >
                  <title>{`${d.label}: ${format(d.value)}`}</title>
                </rect>
                {index % labelEvery === 0 && (
                  <text
                    x={x}
                    y={height - 6}
                    className="fill-muted-foreground text-[10px]"
                  >
                    {d.label.slice(5)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <th scope="row">{d.label}</th>
              <td>{format(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
