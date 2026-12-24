import { useMemo } from 'react';
import type { CSSProperties } from 'react';
import { ExternalLink, MessageSquareText, Radar } from 'lucide-react';
import type { CommunityPricePoint } from '@cardradar/shared';
import { cardTypeShortLabel, formatYuan } from '@cardradar/shared';

interface CommunityHistoryProps {
  points: CommunityPricePoint[];
}

const W = 720;
const H = 210;
const PAD = { left: 52, right: 18, top: 18, bottom: 30 };
const CARD_COLORS: Record<string, string> = {
  ns1: '#0ea5e9',
  ns2_full: '#f97316',
  ns2_hybrid: '#a855f7',
  key_card: '#64748b',
};

function dayLabel(value: string): string {
  const parts = value.split('-');
  if (parts.length !== 3) return value;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

function shortCondition(condition?: string): string {
  if (!condition) return '未标注';
  return condition.replace(/\/V3专享价$/, '');
}

export function CommunityHistory({ points }: CommunityHistoryProps) {
  const chart = useMemo(() => {
    const parsed = points
      .map((point) => {
        const ts = Date.parse(`${point.date}T00:00:00+08:00`);
        return { ...point, ts: Number.isFinite(ts) ? ts : Number.NaN };
      })
      .filter((point) => Number.isFinite(point.ts) && Number.isFinite(point.price));
    if (parsed.length === 0) return null;
    parsed.sort((a, b) => a.ts - b.ts);
    const prices = parsed.map((point) => point.price);
    let min = Math.min(...prices);
    let max = Math.max(...prices);
    if (min === max) {
      min = Math.max(0, min - 15);
      max += 15;
    } else {
      const span = max - min;
      min = Math.max(0, min - span * 0.12);
      max += span * 0.12;
    }
    const step = Math.max(10, Math.round((max - min) / 4 / 10) * 10);
    min = Math.floor(min / step) * step;
    max = Math.ceil(max / step) * step;
    const first = parsed[0]!.ts;
    const last = parsed[parsed.length - 1]!.ts;
    const spanTs = Math.max(1, last - first);
    const plotW = W - PAD.left - PAD.right;
    const plotH = H - PAD.top - PAD.bottom;
    const xFor = (ts: number) => PAD.left + ((ts - first) / spanTs) * plotW;
    const yFor = (value: number) => PAD.top + ((max - value) / (max - min)) * plotH;
    const dots = parsed.map((point) => ({
      ...point,
      x: xFor(point.ts),
      y: yFor(point.price),
      color: CARD_COLORS[point.cardType ?? 'ns1'] ?? '#0ea5e9',
    }));
    const tickValues: number[] = [];
    for (let value = max; value >= min - step * 0.001; value -= step) tickValues.push(value);
    const yTicks = tickValues.map((value) => ({ value, y: yFor(value) }));
    const mid = (first + last) / 2;
    const xTicks = [
      { x: xFor(first), label: dayLabel(parsed[0]!.date) },
      { x: PAD.left + plotW / 2, label: dayLabel(new Date(mid).toISOString().slice(0, 10)) },
      { x: xFor(last), label: dayLabel(parsed[parsed.length - 1]!.date) },
    ];
    const cardTypes = Array.from(new Set(parsed.map((point) => point.cardType ?? 'ns1')));
    return {
      dots,
      yTicks,
      xTicks,
      cardTypes,
      min,
      max,
      lowest: parsed.reduce((best, point) => (point.price < best.price ? point : best), parsed[0]!),
      latest: parsed[parsed.length - 1]!,
      firstDay: parsed[0]!.date,
      lastDay: parsed[parsed.length - 1]!.date,
    };
  }, [points]);

  if (!chart) return null;
  const recent = [...points].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);

  return (
    <section className="detail-section community-history-section">
      <div className="section-heading">
        <div>
          <span className="section-kicker">
            <MessageSquareText size={13} /> COMMUNITY HISTORY
          </span>
          <h2>社区历史好价</h2>
          <p className="section-sub">
            整理自小黑盒用户 @笼中雀sama 的《Switch 好价卡带》系列帖（经公开镜像转录），
            覆盖 {chart.firstDay} 至 {chart.lastDay} 的 {points.length} 条断点记录；这些是帖子标注的券后价 / 福袋价 / 积分价，并非成交价，仅作历史参考。
          </p>
        </div>
        <div className="history-quick-stats">
          <div>
            <span>社区最低价</span>
            <strong>{formatYuan(chart.lowest.price)}</strong>
          </div>
          <div>
            <span>最新记录</span>
            <strong>{formatYuan(chart.latest.price)}</strong>
          </div>
          <div>
            <span>日期跨度</span>
            <strong>{chart.firstDay.slice(0, 7)} – {chart.lastDay.slice(0, 7)}</strong>
          </div>
        </div>
      </div>

      <div className="community-chart-shell">
        <div className="chart-legend">
          <span>
            <i className="legend-dot community" /> 社区报价断点
          </span>
          {chart.cardTypes.map((type) => (
            <span key={type}>
              <i className="legend-dot" style={{ background: CARD_COLORS[type] ?? '#0ea5e9' }} /> {cardTypeShortLabel(type as never)}
            </span>
          ))}
          <span className="chart-range">
            {formatYuan(chart.min)} – {formatYuan(chart.max)}
          </span>
        </div>
        <div className="community-chart-canvas">
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="社区历史好价散点图">
            {chart.yTicks.map((tick) => (
              <g key={tick.y}>
                <line x1={PAD.left} x2={W - PAD.right} y1={tick.y} y2={tick.y} className="chart-grid-line" />
                <text x={PAD.left - 10} y={tick.y + 4} textAnchor="end" className="chart-axis-text">
                  {formatYuan(Math.round(tick.value))}
                </text>
              </g>
            ))}
            {chart.xTicks.map((tick) => (
              <text key={`${tick.x}-${tick.label}`} x={tick.x} y={H - 8} textAnchor="middle" className="chart-axis-text">
                {tick.label}
              </text>
            ))}
            {chart.dots.map((dot, index) => (
              <circle
                key={`${dot.date}-${dot.price}-${index}`}
                cx={dot.x}
                cy={dot.y}
                r={2.6}
                fill={dot.color}
                opacity={0.78}
              />
            ))}
          </svg>
        </div>
        <div className="chart-footer">
          共 {points.length} 条社区记录 · 最低点 {chart.lowest.date} {formatYuan(chart.lowest.price)} ·
          来源以帖子原文为准，不会覆盖每日核实报价
        </div>
      </div>

      <div className="community-history-table-wrap">
        <table className="community-history-table">
          <thead>
            <tr>
              <th>日期</th>
              <th>版本 / 形态</th>
              <th>价格</th>
              <th>口径</th>
              <th>来源</th>
            </tr>
          </thead>
          <tbody>
            {recent.map((point, index) => {
              const href = point.postUrl ?? point.sourceUrl ?? point.mirrorUrl;
              return (
                <tr key={`${point.date}-${point.price}-${index}`}>
                  <td>{point.date}</td>
                  <td>
                    {point.region ?? '未标注'} · {point.cardType ? cardTypeShortLabel(point.cardType) : '未标注'}
                    {point.edition ? ` · ${point.edition}` : ''}
                  </td>
                  <td>
                    <strong>{formatYuan(point.price)}</strong>
                  </td>
                  <td>{shortCondition(point.priceCondition)}</td>
                  <td>
                    {href ? (
                      <a href={href} target="_blank" rel="noreferrer noopener">
                        {point.sourceName?.startsWith('小黑盒') ? '原帖 / 镜像' : point.sourceName ?? '来源'}
                        <ExternalLink size={12} />
                      </a>
                    ) : (
                      point.sourceName ?? '来源'
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="price-history-note">
        <span>
          <Radar size={14} /> 社区价与百亿补贴核实价分开统计，不做混算
        </span>
        <span>数据整理：小黑盒 @笼中雀sama · 公开镜像 pnshap/haojia</span>
      </div>
    </section>
  );
}
