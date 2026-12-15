// The files stay beside the offline page so switching tabs does not decode
// two videos or force a duplicated copy of the recording into the HTML.
export function screening(recordings, starts, stopOrbit) {
  const dialog = document.getElementById('screening')
  const film = document.getElementById('film')
  const clock = document.getElementById('tick')
  const slow = document.getElementById('slow')
  const notice = document.getElementById('missing')
  const set = (selector, id) =>
    dialog
      .querySelectorAll('[data-' + selector + ']')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[selector] === String(id))))
  let mode = null,
    rate = 1
  function read() {
    const t = film.currentTime
    clock.textContent = t.toFixed(2) + ' / ' + (film.duration || 0).toFixed(1)
    const at = starts.findLastIndex((v) => v <= t + 0.0001)
    set('cut', Math.max(0, at))
    slow.setAttribute('aria-pressed', String(rate === 0.5))
  }
  function play() {
    film.play().catch(() => {
      if (film.error && dialog.open) notice.hidden = false
    })
  }
  function show(next, force = false) {
    if (next === mode) {
      if (force) play()
      return
    }
    const resume = force || !film.paused
    const time = film.currentTime
    mode = next
    film.pause()
    notice.hidden = true
    set('movie', mode)
    film.onloadedmetadata = () => {
      film.currentTime = time
      film.playbackRate = rate
      read()
      if (resume && dialog.open) play()
    }
    film.src = recordings[mode]
    film.load()
  }
  function jog(dir) {
    if (!Number.isFinite(film.duration)) return
    film.pause()
    film.currentTime = Math.min(
      film.duration - 0.001,
      Math.max(0, (Math.round(film.currentTime * 60) + dir) / 60),
    )
  }
  document.getElementById('openFilm').addEventListener('click', () => {
    stopOrbit()
    dialog.showModal()
    show(mode || 'pair', true)
  })
  dialog.addEventListener('close', () => film.pause())
  film.addEventListener('timeupdate', read)
  film.addEventListener('seeked', read)
  film.addEventListener('error', () => {
    notice.hidden = false
  })
  film.addEventListener('ratechange', () => {
    rate = film.playbackRate
    read()
  })
  dialog.addEventListener('click', (e) => {
    const btn = e.target.closest('button')
    if (!btn) return
    if (btn.id === 'leave') return dialog.close()
    if (btn === slow) {
      rate = rate === 0.5 ? 1 : 0.5
      film.playbackRate = rate
      read()
      return
    }
    const { cut, movie, jog: dir } = btn.dataset
    if (movie) return show(movie)
    if (dir) return jog(+dir)
    if (cut !== undefined) film.currentTime = starts[+cut]
  })
  dialog.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || document.fullscreenElement) return
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') jog(e.key === 'ArrowLeft' ? -1 : 1)
    else if (e.key === ' ' && e.target === dialog) {
      if (film.paused) play()
      else film.pause()
    } else return
    e.preventDefault()
  })
}
