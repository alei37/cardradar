import { useMemo, useState } from 'react';
import type { CSSProperties, PointerEvent } from 'react';
import type { EshopHistory, EshopHistoryPoint } from '@cardradar/shared';
import { formatYuan } from '@cardradar/shared';

interface EshopHistoryChartProps {
  history: EshopHistory;
}

const W = 720;
const H = 250;
const PAD = { left: 54, right: 22, top: 26, bottom: 38 };

interface Point {
  t: string;
  lowest: number | null;
  hongKong: number | null;
  lowestCountry?: string;
  hkEffective?: number | null;
  hkCurrency?: string | null;
  x: number;
  lowestY: number | null;
  hkY: number | null;
}

function dayLabel(value: string): string {
  const parts = value.split('-');
  return parts.length === 3 ? `${Number(parts[1])}/${Number(parts[2])}` : value;
}

function niceStep(range: number): number {
  if (range <= 0) return 1;
  const raw = range / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const normalized = raw / magnitude;
  const factor = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10;
  return factor * magnitude;
}

function linePath(points: Point[], field: 'lowestY' | 'hkY'): string {
  let path = '';
  let open = false;
  for (const point of points) {
    const y = point[field];
    if (y == null) {
      open = false;
      continue;
    }
    path += `${open ? 'L' : 'M'} ${point.x.toFixed(1)} ${y.toFixed(1)} `;
    open = true;
  }
  return path.trim();
}

export function EshopHistoryChart({ history }: EshopHistoryChartProps) {
  const [hover, setHover] = useState<number | null>(null);

  const chart = useMemo(() => {
    const lowestByDay = new Map<string, EshopHistoryPoint>();
    for (const point of history.lowest) lowestByDay.set(point.t, point);
    const hkByDay = new Map<string, EshopHistoryPoint>();
    for (const point of history.hongKong) hkByDay.set(point.t, point);
    const days = [...new Set([...lowestByDay.keys(), ...hkByDay.keys()])].sort();
    if (days.length === 0) return null;

    let lastLowest: EshopHistoryPoint | null = null;
    let lastHk: EshopHistoryPoint | null = null;
    const raw: Array<{
      t: string;
      lowest: number | null;
      hongKong: number | null;
      lowestCountry?: string;
      hkEffective?: number | null;
      hkCurrency?: string | null;
    }> = [];
    for (const day of days) {
      const lowestPoint: EshopHistoryPoint | null = lowestByDay.get(day) ?? lastLowest;
      const hkPoint: EshopHistoryPoint | null = hkByDay.get(day) ?? lastHk;
      if (lowestPoint) lastLowest = lowestPoint;
      if (hkPoint) lastHk = hkPoint;
      const lowest = lowestPoint?.cnyPrice ?? null;
      const hongKong = hkPoint?.cnyPrice ?? null;
      if (lowest == null && hongKong == null) continue;
      raw.push({
        t: day,
        lowest,
        hongKong,
        lowestCountry: lowestPoint?.country,
        hkEffective: hkPoint?.effectivePrice ?? null,
        hkCurrency: hkPoint?.currency ?? null,
      });
    }
    if (raw.length === 0) return null;
    const values = raw.flatMap((point) =>
      [point.lowest, point.hongKong].filter((value): value is number => value != null),
    );
    if (values.length === 0) return null;
    let min = Math.min(...values);
    let max = Math.max(...values);
    if (min === max) {
      min = Math.max(0, min - 15);
      max += 15;
    } else {
      const span = max - min;
      min = Math.max(0, min - span * 0.18);
      max += span * 0.18;
    }
    const step = niceStep(max - min);
    min = Math.floor(min / step) * step;
    max = Math.ceil(max / step) * step;
    const first = Date.parse(`${raw[0]!.t}T00:00:00+08:00`);
    const last = Date.parse(`${raw[raw.length - 1]!.t}T00:00:00+08:00`);
    const spanTs = Math.max(1, last - first);
    const plotW = W - PAD.left - PAD.right;
    const plotH = H - PAD.top - PAD.bottom;
    const xFor = (t: string) => {
      const ts = Date.parse(`${t}T00:00:00+08:00`);
      return raw.length === 1 || !Number.isFinite(ts)
        ? PAD.left + plotW / 2
        : PAD.left + ((ts - first) / spanTs) * plotW;
    };
    const yFor = (value: number) => PAD.top + ((max - value) / (max - min)) * plotH;
    const points: Point[] = raw.map((point) => ({
      ...point,
      x: xFor(point.t),
      lowestY: point.lowest != null ? yFor(point.lowest) : null,
      hkY: point.hongKong != null ? yFor(point.hongKong) : null,
    }));
    const ticks: number[] = [];
    for (let value = max; value >= min - step * 0.001; value -= step) ticks.push(value);
    const tickIndices =
      points.length <= 3 ? points.map((_, index) => index) : [0, Math.floor((points.length - 1) / 2), points.length - 1];
    return {
      points,
      lowestPath: linePath(points, 'lowestY'),
      hkPath: linePath(points, 'hkY'),
      yTicks: ticks.map((value) => ({ value, y: yFor(value) })),
      xTicks: tickIndices.map((index) => {
        const point = points[index]!;
        return { x: point.x, label: dayLabel(point.t) };
      }),
      hasHk: points.some((point) => point.hongKong != null),
      min,
      max,
    };
  }, [history]);

  if (!chart) {
    return (
      <div className="eshop-history-empty">
        数字版历史从今天的采集快照开始累计；之后每次调价都会进入这里。
      </div>
    );
  }
  const active = hover != null ? chart.points[hover] : null;
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pointerX = ((event.clientX - rect.left) / rect.width) * W;
    let nearest = 0;
    let distance = Infinity;
    chart.points.forEach((point, index) => {
      const current = Math.abs(point.x - pointerX);
      if (current < distance) {
        distance = current;
        nearest = index;
      }
    });
    setHover(nearest);
  };

  return (
    <div
      className="chart-shell eshop-history-chart"
      style={{ '--chart-accent': '#2f6fed' } as CSSProperties}
      onPointerMove={onPointerMove}
      onPointerLeave={() => setHover(null)}
    >
      <div className="chart-legend">
        <span>
          <i className="legend-dot final" /> 最低价区（人民币估算）
        </span>
        {chart.hasHk && (
          <span>
            <i className="legend-dot hk" /> 港服（人民币估算）
          </span>
        )}
        <span className="chart-range">
          {formatYuan(chart.min)} – {formatYuan(chart.max)}
        </span>
      </div>
      <div className="chart-canvas">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="数字版历史价格走势图">
          {chart.yTicks.map((tick) => (
            <g key={tick.y}>
              <line x1={PAD.left} x2={W - PAD.right} y1={tick.y} y2={tick.y} className="chart-grid-line" />
              <text x={PAD.left - 12} y={tick.y + 4} textAnchor="end" className="chart-axis-text">
                {formatYuan(Math.round(tick.value))}
              </text>
            </g>
          ))}
          {chart.xTicks.map((tick) => (
            <g key={`${tick.x}-${tick.label}`}>
              <line x1={tick.x} x2={tick.x} y1={H - PAD.bottom} y2={H - PAD.bottom + 5} className="chart-axis-tick" />
              <text x={tick.x} y={H - 12} textAnchor="middle" className="chart-axis-text">
                {tick.label}
              </text>
            </g>
          ))}
          {chart.hkPath && <path d={chart.hkPath} className="chart-line hk-line" />}
          {chart.lowestPath && <path d={chart.lowestPath} className="chart-line final-line" />}
          {chart.points.map((point, index) => (
            <g key={point.t}>
              {point.hkY != null && <circle cx={point.x} cy={point.hkY} r={hover === index ? 5 : 3} className="chart-point hk-point" />}
              {point.lowestY != null && (
                <circle cx={point.x} cy={point.lowestY} r={hover === index ? 5 : 3} className="chart-point final-point" />
              )}
            </g>
          ))}
          {active && (
            <line
              x1={active.x}
              x2={active.x}
              y1={PAD.top}
              y2={PAD.top + H - PAD.top - PAD.bottom}
              className="chart-cursor"
            />
          )}
        </svg>
        {active && (
          <div
            className="chart-tooltip"
            style={{
              left: `${(active.x / W) * 100}%`,
              top: `${((active.lowestY ?? active.hkY ?? PAD.top) / H) * 100}%`,
            }}
          >
            <strong>{active.t}</strong>
            {active.lowest != null && (
              <span>
                最低价区{active.lowestCountry ? `（${active.lowestCountry}）` : ''} <b>{formatYuan(active.lowest)}</b>
              </span>
            )}
            {active.hongKong != null && (
              <span>
                港服 <b>{formatYuan(active.hongKong)}</b>
              </span>
            )}
          </div>
        )}
      </div>
      <div className="chart-footer">
        共 {chart.points.length} 天 · 人民币金额为按采集时汇率估算，仅作跨区参考
      </div>
    </div>
  );
}
