export function paintDial(root, b, columnPhase) {
  const reel = root.querySelector('.tumbler')
  if (!reel.children.length)
    reel.innerHTML = Array.from({ length: 5 }, () => '<div>' + '<span></span>'.repeat(7) + '</div>').join('')
  for (let j = 0; j < 5; j++) {
    const locked = j < b.locks,
      phase = locked ? 0 : columnPhase(j)
    const node = reel.children[j]
    node.className = locked ? 'latched' : j === b.locks ? 'focus' : ''
    const row = Math.round(phase)
    node.style.transform = 'translateY(' + ((phase - row - 1) * 100) / 7 + '%)'
    if (node.dataset.row === String(row)) continue
    node.dataset.row = row
    for (let i = 0; i < 7; i++) {
      const n = (((i - 3 - row) % 7) + 7) % 7
      node.children[i].textContent = b.symbols[j][n]
      node.children[i].className = n === 0 ? 'lit' : ''
    }
  }
}
