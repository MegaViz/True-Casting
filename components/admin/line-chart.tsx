"use client";

/** Accessible multi-line chart (SVG, no library); a hidden table has the values. */
import { useId } from "react";

export interface LineSeries {
  name: string;
  values: number[];
  /** Dashed lines are told apart without relying on color. */
  dashed?: boolean;
}

const WIDTH = 560;

export function LineChart({
  title,
  labels,
  series,
  format = (v) => v.toLocaleString("en-IN"),
  height = 165,
  target,
  showTotals = true,
}: {
  title: string;
  labels: string[];
  series: LineSeries[];
  format?: (value: number) => string;
  height?: number;
  target?: { label: string; value: number };
  /** Off for values that must not be added up (daily actives). */
  showTotals?: boolean;
}) {
  const id = useId();
  const chartHeight = height - 24;
  const max = Math.max(
    1,
    target?.value ?? 0,
    ...series.flatMap((s) => s.values),
  );
  const x = (i: number) =>
    labels.length > 1 ? (i / (labels.length - 1)) * (WIDTH - 8) + 4 : WIDTH / 2;
  const y = (v: number) => chartHeight - (v / max) * (chartHeight - 10);
  const labelEvery = Math.ceil(labels.length / 8);
  return (
    <figure className="space-y-2" aria-labelledby={`${id}-title`}>
      <figcaption
        id={`${id}-title`}
        className="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
      >
        {title}
      </figcaption>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {series.map((s) => (
          <li key={s.name} className="flex items-center gap-1.5">
            <svg width="18" height="4" aria-hidden="true">
              <line
                x1="0"
                x2="18"
                y1="2"
                y2="2"
                strokeWidth="2"
                strokeDasharray={s.dashed ? "4 3" : undefined}
                className={s.dashed ? "stroke-foreground" : "stroke-brand"}
              />
            </svg>
            {s.name}
            {showTotals && (
              <>
                :{" "}
                <span className="font-semibold tabular-nums">
                  {format(s.values.reduce((a, b) => a + b, 0))}
                </span>
              </>
            )}
          </li>
        ))}
      </ul>
      <svg
        role="img"
        aria-labelledby={`${id}-title`}
        viewBox={`0 0 ${WIDTH} ${height}`}
        className="h-auto w-full"
      >
        <line
          x1={0}
          x2={WIDTH}
          y1={chartHeight}
          y2={chartHeight}
          className="stroke-border"
        />
        {target && (
          <g>
            <line
              x1={0}
              x2={WIDTH}
              y1={y(target.value)}
              y2={y(target.value)}
              strokeDasharray="2 4"
              className="stroke-muted-foreground"
            />
            <text
              x={4}
              y={y(target.value) - 4}
              className="fill-muted-foreground text-[10px]"
            >
              {target.label}
            </text>
          </g>
        )}
        {series.map((s) => (
          <polyline
            key={s.name}
            fill="none"
            strokeWidth={2}
            strokeDasharray={s.dashed ? "4 3" : undefined}
            className={s.dashed ? "stroke-foreground" : "stroke-brand"}
            points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
          />
        ))}
        {labels.map((label, i) => (
          <rect
            key={`hit-${label}`}
            x={x(i) - WIDTH / labels.length / 2}
            y={0}
            width={WIDTH / labels.length}
            height={chartHeight}
            className="fill-transparent hover:fill-foreground/5"
          >
            <title>
              {[
                label,
                ...series.map((s) => `${s.name}: ${format(s.values[i] ?? 0)}`),
              ].join("\n")}
            </title>
          </rect>
        ))}
        {labels.map((label, i) =>
          i % labelEvery === 0 ? (
            <text
              key={label}
              x={x(i)}
              y={height - 6}
              className="fill-muted-foreground text-[10px]"
            >
              {label.slice(5)}
            </text>
          ) : null,
        )}
      </svg>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            {series.map((s) => (
              <th key={s.name} scope="col">
                {s.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {labels.map((label, i) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              {series.map((s) => (
                <td key={s.name}>{format(s.values[i] ?? 0)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
