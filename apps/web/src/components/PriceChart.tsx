import { useMemo, useState } from 'react';
import type { CSSProperties, PointerEvent } from 'react';
import type { PricePoint } from '@cardradar/shared';
import { formatYuan } from '@cardradar/shared';
import { PriceTrendIcon } from './CardIcons';

interface PriceChartProps {
  history: PricePoint[];
  accent?: string;
}

const W = 720;
const H = 270;
const PAD = { left: 54, right: 22, top: 26, bottom: 38 };

interface ChartPoint extends PricePoint {
  ts: number;
  x: number;
  finalY: number | null;
  listY: number | null;
}

function dayLabel(value: string): string {
  const parts = value.split('-');
  if (parts.length !== 3) return value;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

function niceStep(range: number): number {
  if (range <= 0) return 1;
  const raw = range / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const normalized = raw / magnitude;
  const factor = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10;
  return factor * magnitude;
}

function buildLinePath(points: ChartPoint[], field: 'finalY' | 'listY'): string {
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

export function PriceChart({ history, accent = '#e60012' }: PriceChartProps) {
  const [hover, setHover] = useState<number | null>(null);

  const chart = useMemo(() => {
    const parsed = history
      .map((point) => {
        const ts = Date.parse(`${point.t}T00:00:00+08:00`);
        return { ...point, ts: Number.isFinite(ts) ? ts : Date.parse(point.t) };
      })
      .filter((point) => Number.isFinite(point.ts))
      .sort((a, b) => a.ts - b.ts);

    const values = parsed.flatMap((point) =>
      [point.finalPrice, point.listPrice].filter((value): value is number => value != null),
    );
    if (parsed.length === 0 || values.length === 0) return null;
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
    const firstTs = parsed[0]!.ts;
    const lastTs = parsed[parsed.length - 1]!.ts;
    const spanTs = Math.max(1, lastTs - firstTs);
    const plotW = W - PAD.left - PAD.right;
    const plotH = H - PAD.top - PAD.bottom;
    const xFor = (ts: number) =>
      parsed.length === 1 ? PAD.left + plotW / 2 : PAD.left + ((ts - firstTs) / spanTs) * plotW;
    const yFor = (value: number) => PAD.top + ((max - value) / (max - min)) * plotH;

    const points: ChartPoint[] = parsed.map((point) => ({
      ...point,
      x: xFor(point.ts),
      finalY: point.finalPrice != null ? yFor(point.finalPrice) : null,
      listY: point.listPrice != null ? yFor(point.listPrice) : null,
    }));

    const finalPoints = points.filter((point) => point.finalY != null);
    const areaPath =
      finalPoints.length >= 2
        ? `${buildLinePath(points, 'finalY')} L ${finalPoints[finalPoints.length - 1]!.x.toFixed(1)} ${PAD.top + plotH} L ${finalPoints[0]!.x.toFixed(1)} ${PAD.top + plotH} Z`
        : '';

    const tickValues: number[] = [];
    for (let value = max; value >= min - step * 0.001; value -= step) {
      tickValues.push(value);
    }
    const yTicks = tickValues.map((value) => ({
      value,
      y: PAD.top + ((max - value) / (max - min)) * plotH,
    }));

    const tickIndices =
      points.length <= 3
        ? points.map((_, index) => index)
        : [0, Math.floor((points.length - 1) / 2), points.length - 1];
    const xTicks = tickIndices.map((index) => {
      const point = points[index]!;
      return { x: point.x, label: dayLabel(point.t) };
    });

    return {
      points,
      finalPath: buildLinePath(points, 'finalY'),
      listPath: buildLinePath(points, 'listY'),
      areaPath,
      yTicks,
      xTicks,
      hasList: points.some((point) => point.listPrice != null),
      min,
      max,
    };
  }, [history]);

  if (!chart) {
    return (
      <div className="chart-empty">
        <span className="chart-empty-icon">
          <PriceTrendIcon size={26} />
        </span>
        <div>
          <strong>价格曲线正在积累</strong>
          <p>数据从收录当天开始记录，采集器每次运行都会留下采样；有了历史点后会自动画页面标价与到手参考价走势。</p>
        </div>
      </div>
    );
  }

  const active = hover != null ? chart.points[hover] : null;

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const target = event.currentTarget;
    const rect = target.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = (event.clientX - rect.left) / rect.width;
    const pointerX = ratio * W;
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
      className="chart-shell"
      style={{ '--chart-accent': accent } as CSSProperties}
      onPointerMove={onPointerMove}
      onPointerLeave={() => setHover(null)}
    >
      <div className="chart-legend">
        <span>
          <i className="legend-dot final" /> 到手参考价
        </span>
        {chart.hasList && (
          <span>
            <i className="legend-dash" /> 页面标价
          </span>
        )}
        <span className="chart-range">
          {formatYuan(chart.min)} – {formatYuan(chart.max)}
        </span>
      </div>
      <div className="chart-canvas">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="卡带价格历史走势图">
          <defs>
            <linearGradient id="price-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-accent)" stopOpacity="0.26" />
              <stop offset="100%" stopColor="var(--chart-accent)" stopOpacity="0.02" />
            </linearGradient>
          </defs>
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
          {chart.areaPath && <path d={chart.areaPath} fill="url(#price-area)" />}
          {chart.listPath && <path d={chart.listPath} className="chart-line list-line" />}
          {chart.finalPath && <path d={chart.finalPath} className="chart-line final-line" />}
          {chart.points.map((point, index) => (
            <g key={point.t}>
              {point.listY != null && <circle cx={point.x} cy={point.listY} r={3} className="chart-point list-point" />}
              {point.finalY != null && (
                <circle
                  cx={point.x}
                  cy={point.finalY}
                  r={hover === index ? 5.5 : 3.5}
                  className="chart-point final-point"
                />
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
              top: active.finalY != null ? `${(active.finalY / H) * 100}%` : '20%',
            }}
          >
            <strong>{active.t}</strong>
            {active.finalPrice != null && (
              <span>
                到手参考价 <b>{formatYuan(active.finalPrice)}</b>
              </span>
            )}
            {active.listPrice != null && (
              <span>
                页面标价 <b>{formatYuan(active.listPrice)}</b>
              </span>
            )}
          </div>
        )}
      </div>
      <div className="chart-footer">
        共 {chart.points.length} 天记录 · 记录起点 {chart.points[0]?.t} · 历史最低口径为“收录以来最低”
      </div>
    </div>
  );
}
