// Player-facing names and all text supplied by the network are untrusted.
export const escapeHtml = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )

const destinations = {
  home: '大厅',
  stash: '仓库',
  market: '交易行',
  tasks: '部门',
  base: '特勤处',
  settings: '设置',
  kit: '配装',
}
export const returnLabel = (name) => '返回' + (destinations[name] ?? '')
