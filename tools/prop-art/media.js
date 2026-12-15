// Local sidecar files. Open only when the reader explicitly selects them.
const root = './实机截图/美术升级/'
const chapters = [
  [0, '武器库'],
  [14.5, '双款对照'],
  [23.3, '改装台'],
  [34.9, '第一人称 Ⅰ'],
  [43.1, '第一人称 Ⅱ'],
]

export function filmDialog(dialog) {
  const video = dialog.querySelector('video')
  const row = dialog.querySelector('#chapters')
  const error = dialog.querySelector('#missing-film')
  for (const [seconds, title] of chapters) {
    const button = document.createElement('button')
    const time = document.createElement('span')
    time.textContent = '00:' + String(Math.floor(seconds)).padStart(2, '0')
    button.append(time, title)
    button.onclick = () => {
      video.currentTime = seconds
      play()
    }
    row.append(button)
  }
  function play() {
    video.play().catch(() => {
      // Manual playback is still available in browsers blocking autoplay.
      if (video.error) failed()
    })
  }
  function failed() {
    if (!dialog.open || !video.hasAttribute('src')) return
    video.hidden = row.hidden = true
    error.hidden = false
  }
  function highlight() {
    const index = chapters.findLastIndex(([time]) => time <= video.currentTime)
    for (const [i, button] of Array.from(row.children).entries()) {
      if (i === index) button.setAttribute('aria-current', 'true')
      else button.removeAttribute('aria-current')
    }
  }
  let bookmark = 0
  video.addEventListener('timeupdate', highlight)
  video.addEventListener('error', failed)
  dialog.addEventListener('close', () => {
    if (dialog.open) return
    if (video.readyState >= 1) bookmark = video.ended ? 0 : video.currentTime
    video.pause()
    video.removeAttribute('src')
    video.load()
  })
  return () => {
    video.hidden = row.hidden = false
    error.hidden = true
    dialog.showModal()
    video.src = root + '武器库与检视实录.mp4'
    if (bookmark) video.currentTime = bookmark
    highlight()
    play()
  }
}

export function stillsDialog(dialog, fit) {
  const image = dialog.querySelector('img')
  const label = dialog.querySelector('strong')
  const steps = dialog.querySelector('#still-steps')
  const count = steps.querySelector('output')
  const error = dialog.querySelector('#missing-still')
  const hint = dialog.querySelector('#light-hint')
  let files = [],
    index = 0
  function setImage(name, url) {
    fit()
    label.textContent = image.alt = name
    image.hidden = false
    error.hidden = true
    hint.hidden = files.length > 0
    steps.hidden = !hint.hidden
    image.src = url
    if (!dialog.open) dialog.showModal()
  }
  function go(n) {
    if (!files.length) return
    index = (n + files.length) % files.length
    const f = files[index]
    count.textContent = index + 1 + ' / ' + files.length
    setImage('三作对照 · ' + f.title, root + '三作对照/' + encodeURIComponent(f.name) + '.jpg')
  }
  image.addEventListener('error', () => {
    if (!dialog.open || !image.hasAttribute('src')) return
    image.hidden = true
    error.hidden = false
  })
  dialog.addEventListener('keydown', (e) => {
    if (!files.length || e.altKey || e.ctrlKey || e.metaKey || !['ArrowLeft', 'ArrowRight'].includes(e.key))
      return
    e.preventDefault()
    go(index + (e.key === 'ArrowLeft' ? -1 : 1))
  })
  dialog.addEventListener('close', () => {
    if (dialog.open) return
    image.removeAttribute('src')
    files = []
  })
  return {
    photo(pic) {
      files = []
      setImage(pic.alt, pic.src)
    },
    collection(entries, selected) {
      files = entries.map((entry, i) => {
        const item = !!entry.code
        const number = String(item ? entry.n : i + 1).padStart(2, '0')
        const title = item ? entry.code : entry.label
        return { title, name: (item ? '' : '场景-') + number + '-' + title }
      })
      go(Math.max(entries.indexOf(selected), 0))
    },
    prev: () => go(index - 1),
    next: () => go(index + 1),
  }
}
