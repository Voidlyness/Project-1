import * as L from './logic.js';
import { el, svg, kg, num, niceDate } from './dom.js';

const H = 220, LEFT = 40, TOP = 14, BOTTOM = 24;
const niceStep = (span, options) => options.find((s) => span / s <= 5) ?? options.at(-1);

function frame(box, right, lo, hi, step, label, format = num) {
  const W = Math.max(260, box.clientWidth);
  const y = (v) => TOP + ((hi - v) / (hi - lo)) * (H - TOP - BOTTOM);
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': `${label}. The table below has every value.` });
  for (let v = lo; v <= hi; v += step) {
    root.append(svg('line', { x1: LEFT, x2: W - right, y1: y(v), y2: y(v), stroke: v === 0 ? 'var(--axis)' : 'var(--grid)' }));
    root.append(svg('text', { x: LEFT - 8, y: y(v) + 4, 'text-anchor': 'end' }, format(v)));
  }
  return { W, y, root };
}
// Follows the pointer to the nearest point and shows its tooltip.
function hover(box, root, W, xs, rows, onPick) {
  const tip = el('div', { className: 'tip', hidden: true });
  const point = (e) => {
    const px = e.clientX - root.getBoundingClientRect().left;
    const i = xs.reduce((best, x, j) => (Math.abs(x - px) < Math.abs(xs[best] - px) ? j : best), 0);
    onPick(i);
    tip.replaceChildren(...rows(i).map(([value, text]) => el('div', {}, el('strong', { textContent: value }), ` ${text}`)));
    tip.hidden = false;
    tip.style.left = `${Math.min(Math.max(0, xs[i] - tip.offsetWidth / 2), W - tip.offsetWidth)}px`;
  };
  root.addEventListener('pointermove', point);
  root.addEventListener('pointerdown', point);
  root.addEventListener('pointerleave', () => { tip.hidden = true; onPick(-1); });
  box.replaceChildren(root, tip);
}
export const empty = (box, text) => box.replaceChildren(el('p', { className: 'muted', textContent: text }));

export function weightChart(box, series, goals) {
  if (series.length < 2) return empty(box, 'Two weigh-ins in this period and your graph starts here.');
  const right = 44;
  const vals = series.flatMap((s) => [s.kg, s.avg]);
  // A goal line only joins when it wouldn't flatten the data.
  const near = goals.filter((g) => g > Math.min(...vals) - 6 && g < Math.max(...vals) + 6);
  vals.push(...near);
  const min = Math.min(...vals), max = Math.max(...vals);
  const step = niceStep(max - min, [1, 2, 5, 10, 20, 50]);
  let lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  if (lo === hi) { lo -= step; hi += step; }
  const { W, y, root } = frame(box, right, lo, hi, step, 'Weight over time');
  const first = series[0].date, end = series.at(-1), total = L.daysBetween(first, end.date);
  const x = (d) => LEFT + (L.daysBetween(first, d) / total) * (W - LEFT - right);
  root.append(svg('text', { x: LEFT, y: H - 4 }, niceDate(first)));
  root.append(svg('text', { x: W - right, y: H - 4, 'text-anchor': 'end' }, niceDate(end.date)));
  for (const g of near) {
    root.append(svg('line', { x1: LEFT, x2: W - right, y1: y(g), y2: y(g), stroke: 'var(--ink2)', 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }));
    root.append(svg('text', { x: LEFT + 4, y: y(g) - 5 }, `Goal ${kg(g)}`));
  }
  for (const s of series) root.append(svg('circle', { cx: x(s.date), cy: y(s.kg), r: series.length > 60 ? 2 : 4, fill: 'var(--dot)' }));
  root.append(svg('polyline', { points: series.map((s) => `${x(s.date)},${y(s.avg)}`).join(' '), fill: 'none', stroke: 'var(--passed)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  root.append(svg('circle', { cx: x(end.date), cy: y(end.avg), r: 5, fill: 'var(--passed)', stroke: 'var(--surface)', 'stroke-width': 2 }));
  root.append(svg('text', { x: x(end.date) + 9, y: y(end.avg) + 4, class: 'end' }, kg(end.avg)));
  const cross = svg('line', { y1: TOP, y2: H - BOTTOM, stroke: 'var(--ink2)', visibility: 'hidden' });
  root.append(cross);
  const xs = series.map((s) => x(s.date));
  hover(box, root, W, xs, (i) => [[`${kg(series[i].kg)} kg`, `on ${niceDate(series[i].date)}`], [`${kg(series[i].avg)} kg`, '7-day average']], (i) => {
    cross.setAttribute('visibility', i < 0 ? 'hidden' : 'visible');
    if (i >= 0) { cross.setAttribute('x1', xs[i]); cross.setAttribute('x2', xs[i]); }
  });
}

// Columns from a zero baseline. Each row: { key, parts: [{ value, color }], tip: [[value, text]] }
export function barChart(box, rows, label, steps) {
  const right = 4;
  const max = Math.max(...rows.map((r) => r.parts.reduce((t, p) => t + p.value, 0)));
  const step = niceStep(max, steps);
  const { W, y, root } = frame(box, right, 0, Math.max(step, Math.ceil(max / step) * step), step, label, (v) => (max >= 10000 && v ? `${v / 1000}K` : num(v)));
  const band = (W - LEFT - right) / rows.length;
  const width = Math.min(24, Math.max(2, band - 2));
  const xs = rows.map((_, i) => LEFT + band * (i + 0.5));
  const groups = rows.map((r, i) => {
    const g = svg('g');
    const parts = r.parts.filter((p) => p.value > 0);
    let sum = 0;
    parts.forEach((p, j) => {
      const bottom = y(sum) - (j ? 2 : 0);
      sum += p.value;
      const top = Math.min(y(sum), bottom - 1), left = xs[i] - width / 2;
      const c = j === parts.length - 1 ? Math.min(4, width / 2, bottom - top) : 0;
      g.append(svg('path', { fill: p.color, d: `M${left} ${bottom}V${top + c}Q${left} ${top} ${left + c} ${top}H${left + width - c}Q${left + width} ${top} ${left + width} ${top + c}V${bottom}Z` }));
    });
    root.append(g);
    return g;
  });
  root.append(svg('text', { x: LEFT, y: H - 4 }, niceDate(rows[0].key)));
  if (rows.length > 1) root.append(svg('text', { x: W - right, y: H - 4, 'text-anchor': 'end' }, niceDate(rows.at(-1).key)));
  hover(box, root, W, xs, (i) => rows[i].tip, (i) => groups.forEach((g, j) => g.setAttribute('opacity', i < 0 || i === j ? 1 : 0.4)));
}
