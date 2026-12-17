const art = {
  forward: '<path fill="currentColor" stroke="none" d="M1 4h6l7 8-7 8H1l7-8zm10 0h5l7 8-7 8h-5l7-8z"/>',
  people: '<circle cx="9" cy="7" r="3.4"/><path d="M2 20v-1a7 6 0 0 1 14 0v1zM16 4a3.3 3.3 0 0 1 0 6.5M18 13q4 1 4 6v1h-3"/>',
  pin: '<path d="M19 10q0 5-7 12Q5 15 5 10a7 7 0 0 1 14 0Z"/><circle cx="12" cy="10" r="2.2"/>',
  clock: '<circle cx="12" cy="13" r="8"/><path d="M12 7v6l4 2M9 2h6m2 3 2-2"/>',
  gear: '<path d="m9 4 1-2h4l1 2 3 1 2 1 2 4-2 2 1 3-2 4-3 0-2 3h-4l-2-3H5l-2-4 1-3-2-2 2-4 2-1z"/><circle cx="12" cy="12" r="4"/>',
  vault: '<path d="M2 8 12 3l10 5v12H2zM6 20V10h12v10M7 14h10m-10 3h10"/>',
  bag: '<path d="M5 10V7q0-3 4-3h6q4 0 4 3v3m-14 0h14v11H5zM9 4V2h6v2M4 12H2v7h3m15-7h2v7h-3M8 14h8M9 17h6"/>',
  shield: '<path d="M12 2 3 5v7q0 5 9 10 9-5 9-10V5zM12 6v12"/>',
  blade: '<path d="m3 19 6-6m-3-1 6 6m-3-4L21 2l-2 7-8 7-3 1-4 5-2-2z"/>',
  heal: '<rect x="2" y="6" width="20" height="15" rx="2"/><path d="M8 6V3h8v3M12 9v9m-4-4.5h8" stroke-width="2.6"/>',
  crate: '<path d="M2 7h20v13H2zm0 5h20M7 7V5h10v2M6 10v4m12-4v4"/>',
  exit: '<path d="M11 3H3v18h8m-2-9h13l-5-5m0 10 5-5"/>',
  chip: '<path d="M5 5h14v14H5zM9 9h6v6H9zM8 2v3m4-3v3m4-3v3M8 19v3m4-3v3m4-3v3M2 8h3m-3 4h3m-3 4h3m14-8h3m-3 4h3m-3 4h3"/>',
  disk: '<rect x="4" y="2" width="16" height="20" rx="2"/><circle cx="12" cy="10" r="5"/><path d="m12 10 4 6M7 19h10"/>',
  cell: '<path d="M2 6h20v15H2zM5 6V3h4v3m6 0V3h4v3M2 9h20m-16 6h4m-2-2v4m6-2h4"/>',
  card: '<rect x="1" y="5" width="22" height="14" rx="2"/><path d="M2 9h20M5 14h5m6 1h3"/>',
  coin: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="7"/><path d="m12 8 3 4-3 4-3-4z"/>',
  coil: '<ellipse cx="8" cy="12" rx="6" ry="9"/><ellipse cx="8" cy="12" rx="3" ry="5"/><path d="M8 3h8c8 0 8 18 0 18H8m6-18q7 9 0 18"/>',
  watch: '<circle cx="12" cy="12" r="7"/><path d="m8 6 1-5h6l1 5m0 12-1 5H9l-1-5m4-10v4l3 1"/>',
  ammo: '<path fill="currentColor" d="M3 19V8l2-5 2 5v11zm7 0V8l2-5 2 5v11zm7 0V8l2-5 2 5v11zM2 22h6m1 0h6m1 0h6"/>',
  sidearm: '<path d="M2 6h19l1 4h-4l2 9h-5l-2-8H2zm6 5v3h6M3 8h17"/>',
  rifle:
    '<path fill="currentColor" stroke="none" d="M0 8h16l6-2h11V4h8v2h18v2h7v1h14v3H66v1H47l2 6-7 2-3-7H29l-2 7h-5l2-8H13L2 17H0zM32 1h11v3H32zM56 5h2V3h2v3h-4z"/>',
  pilot:
    '<path fill="#263234" stroke="#88958e" d="M2 23v-3l6-4L5 9l2-6 5-2 6 2 1 6-2 7 5 4v3"/><path fill="#8b9180" stroke="#323933" d="m4 10 2-6 5-2 6 1 3 5-2 2H6z"/><path stroke="#9ba69b" d="M6 8h12M4 10v4h2m14-4v4h-2M7 17l5 5 5-5"/><path stroke="#c6ae7b" fill="#1b2122" d="M6 10h12l-1 3h-4l-1-1-1 1H7z"/><path fill="#4d5450" stroke="#222e2f" d="m12 12 4 2v3l-4 3-4-3v-3z"/><path stroke="#969989" d="M9 15h6m-5 2h4M9 6h6"/>',
}
export function icon(name) {
  return (
    '<svg viewBox="0 0 ' +
    (name === 'rifle' ? '80' : '24') +
    ' 24" fill="none" stroke="currentColor" stroke-width="' +
    (name === 'pilot' ? 0.78 : 1.75) +
    '" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' +
    art[name] +
    '</svg>'
  )
}
