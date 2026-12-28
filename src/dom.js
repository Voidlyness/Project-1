export const $ = (id) => document.getElementById(id);
export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
export function svg(tag, attrs = {}, text) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text != null) node.textContent = text;
  return node;
}
export const kg = (n) => n.toFixed(1);
export const num = (n) => n.toLocaleString();
export const niceDate = (s, opts = { day: 'numeric', month: 'short' }) =>
  new Date(`${s}T12:00:00`).toLocaleDateString(undefined, opts);
