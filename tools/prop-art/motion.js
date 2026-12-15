// A single 2-up video means pausing and scrubbing cannot desynchronise
// the two pictures. The track contains 24 contiguous five-second segments.
export function motionDialog(dialog, items) {
  const box = (key) => dialog.querySelector('#motion-' + key)
  const count = items.length,
    fps = 60,
    span = 5 * fps
  const select = box('item'),
    slider = box('seek'),
    video = dialog.querySelector('video')
  const repeat = box('repeat'),
    speed = box('rate'),
    play = box('play')
  const padded = (n, l) => String(n).padStart(l, '0')
  for (const it of items) select.add(new Option(padded(it.n, 2) + '  ' + it.code, String(it.id)))
  let active = 0,
    frame = 0,
    loop = true,
    slow = false,
    raf
  const showing = () => dialog.open && video.hasAttribute('src')
  const update = (n) => {
    frame = Math.min(span - 1, Math.max(0, n))
    slider.value = String(frame)
    box('frame').textContent = padded(frame + 1, 3) + ' / ' + span
    box('time').textContent = (frame / fps).toFixed(2) + ' s'
    slider.setAttribute('aria-valuetext', '第 ' + (frame + 1) + ' 帧')
    slider.style.setProperty('--elapsed', (frame / (span - 1)) * 100 + '%')
  }
  const stepTo = (index, n) => {
    active = (index + count) % count
    select.selectedIndex = active
    update(n)
    // Seek into the frame, away from exact boundaries in the MP4 timeline.
    video.currentTime = (active * span + frame + 0.15) / fps
  }
  const resume = () =>
    video.play().catch(() => {
      if (video.error) failed()
    })
  function toggle() {
    if (video.paused) {
      if (video.ended || frame === span - 1) stepTo(active, 0)
      resume()
    } else video.pause()
  }
  function setFrame(n) {
    video.pause()
    stepTo(active, n)
  }
  function failed() {
    if (!showing()) return
    box('error').hidden = false
    dialog.querySelector('.motion-console').hidden = video.hidden = true
    cancelAnimationFrame(raf)
  }
  function updateClock() {
    if (!showing() || video.error) return
    if (!video.seeking && !video.paused && video.readyState >= 2) {
      const absolute = Math.floor(video.currentTime * fps + 0.0001)
      const offset = absolute - active * span
      if (offset >= span || offset < 0) {
        if (loop) stepTo(active, 0)
        else {
          active = Math.min(count - 1, Math.floor(absolute / span))
          select.selectedIndex = active
          update(absolute % span)
        }
      } else if (offset !== frame) update(offset)
    }
    raf = requestAnimationFrame(updateClock)
  }
  function status() {
    play.textContent = video.paused ? '播放' : '暂停'
  }
  function setSpeed(next) {
    slow = next
    const rate = next ? 0.5 : 1
    video.defaultPlaybackRate = video.playbackRate = rate
    speed.setAttribute('aria-pressed', String(slow))
  }
  video.addEventListener('playing', status)
  video.addEventListener('pause', status)
  video.addEventListener('error', failed)
  video.addEventListener('ended', () => {
    if (!showing()) return
    if (loop) {
      stepTo(active, 0)
      resume()
    } else {
      update(span - 1)
      status()
    }
  })
  video.addEventListener('click', toggle)
  select.addEventListener('change', () => stepTo(select.selectedIndex, frame))
  slider.addEventListener('input', () => setFrame(Number(slider.value)))
  box('prev').onclick = () => stepTo(active - 1, frame)
  box('next').onclick = () => stepTo(active + 1, frame)
  box('minus').onclick = () => setFrame(frame - 1)
  box('plus').onclick = () => setFrame(frame + 1)
  for (const b of dialog.querySelectorAll('[data-frame]')) b.onclick = () => setFrame(+b.dataset.frame)
  play.onclick = toggle
  repeat.onclick = () => {
    loop = !loop
    repeat.setAttribute('aria-pressed', String(loop))
  }
  speed.onclick = () => setSpeed(!slow)
  dialog.addEventListener('keydown', (e) => {
    if (!showing() || e.ctrlKey || e.metaKey || e.altKey || e.target === select) return
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      setFrame(frame + (e.key === 'ArrowRight' ? 1 : -1))
    }
  })
  dialog.addEventListener('close', () => {
    if (dialog.open) return
    cancelAnimationFrame(raf)
    video.pause()
    video.removeAttribute('src')
    video.load()
  })
  return (item) => {
    const index = items.indexOf(item)
    if (index < 0) return
    box('error').hidden = true
    dialog.querySelector('.motion-console').hidden = video.hidden = false
    dialog.showModal()
    video.src = './实机截图/美术升级/24件检视动作对照.mp4'
    setSpeed(slow)
    stepTo(index, 0)
    resume()
    cancelAnimationFrame(raf)
    raf = requestAnimationFrame(updateClock)
  }
}
