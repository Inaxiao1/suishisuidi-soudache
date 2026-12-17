import { supplyIcon } from './supplyIcon.js'
import { items } from './cargo.js'
export const safe = (t) =>
  String(t).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
export const button = (key, label, cls = '', disabled = false, aria = '') =>
  '<button type="button" data-action="' +
  key +
  '" class="' +
  cls +
  '"' +
  (disabled ? ' disabled' : '') +
  (aria ? ' aria-label="' + safe(aria) + '" title="' + safe(aria) + '"' : '') +
  '>' +
  label +
  '</button>'
export const art = (id) => {
  return supplyIcon(id, items[id][5])
}
