import {
  actions,
  groups,
  codeName,
  keyName,
  bindings,
  assignment,
  saveBindings,
  mobile,
  applyDevice,
  device,
  inputMode,
  detectDevice,
  modes,
} from './controls.js'
import { preferences, controls, savePreference, controlName } from './preferences.js'
import { icon } from '../icons.js'
import { editLayout } from './touchEditor.js'
import { HIGH_QUALITY, LOW_QUALITY, MINIMAL_QUALITY } from '../graphics.js'

const presets = [
  [HIGH_QUALITY, '高画质', '保留精细阴影、水面倒影和抗锯齿'],
  [LOW_QUALITY, '低画质', '降低渲染分辨率，精简光影效果'],
  [MINIMAL_QUALITY, '极简', '帧率优先，减少植被细节和特效。下局加载精简贴图'],
]

function keyTable() {
  return (
    '<div class="cs-keygrid">' +
    Object.entries(groups)
      .map(
        ([name, list]) =>
          '<section><h3>' +
          name +
          '</h3>' +
          Object.entries(list)
            .map(
              ([k, label]) =>
                '<button type="button" data-rebind="' +
                k +
                '" aria-label="修改' +
                label +
                '"><span>' +
                label +
                '</span><kbd>' +
                keyName(k) +
                '</kbd></button>',
            )
            .join('') +
          '</section>',
      )
      .join('') +
    '</div>'
  )
}
function range(k, s) {
  const [, min, max] = controls[k]
  const text = controlName(k)
  return (
    '<label class="cs-range"><span>' +
    text +
    '</span><input type="range" min="' +
    min +
    '" max="' +
    max +
    '" value="' +
    s[k] +
    '" data-setting="' +
    k +
    '"><output>' +
    s[k] +
    '</output></label>'
  )
}
export function settingsView(inGame = false) {
  const s = preferences(),
    auto = inputMode(),
    phone = mobile()
  const options = { auto: '自动识别', ...modes }
  return `<article class="cs-panel" aria-label="操作设置">
    <header class="cs-head"><h2>${icon('gear')}操作设置</h2><small>操作设备　<strong>${modes[device()] ?? modes[detectDevice()]}</strong>　·　本机保存</small>
    ${inGame ? '<button type="button" data-room-action="pause">返回菜单</button>' : ''}</header>
    <div class="cs-body" data-scroll="control-options">
      <section class="cs-selector">
        <div><h3>操作方式</h3><small>检测到${modes[detectDevice()]}设备</small></div>
        <div role="group" aria-label="操作方式">${Object.entries(options)
          .map(
            ([v, name]) =>
              `<button type="button" data-device-mode="${v}" aria-pressed="${v === auto}">${name}</button>`,
          )
          .join('')}</div>
      </section>
      <section class="cs-selector cs-quality">
        <div><h3>画质</h3><small>${presets.find(([value]) => value === s.quality)[2]}</small></div>
        <div role="group" aria-label="画质">
          ${presets.map(([value, label]) => `<button type="button" data-quality="${value}" aria-pressed="${s.quality === value}">${label}</button>`).join('')}
        </div>
      </section>
      <div class="cs-columns">
        <div>
          <section><h3>视角与灵敏度</h3>
          ${['sens', 'zoom', 'fov', 'motion'].map((k) => range(k, s)).join('')}
          <small>瞄准灵敏度为基础灵敏度的百分比。单枪精校优先生效。</small></section>
          <section><h3>声音与显示</h3>${range('volume', s)}
          <div class="cs-row">${globalThis.document?.fullscreenEnabled ? '<button data-option="fullscreen">切换全屏</button>' : ''}<button data-option="reset">恢复参数</button></div></section>
        </div>
        <div>
          ${
            phone
              ? `<section class="cs-touch">
            <h3>触控布局</h3>
            <div class="cs-sketch" aria-hidden="true"><i></i><b>＋</b><em></em><em></em><em></em></div>
            <button type="button" class="cs-primary" data-option="layout">自定义按键布局 ${icon('forward')}</button>
            <p>左摇杆移动，用力前推冲刺。滑动空白处转向，按住开火可跟枪。轻点瞄准或下蹲，再点一次取消。</p>
            <small>拖动调整位置，支持大小与透明度。横屏和竖屏分别保存。</small>
          </section>`
              : `<div class="cs-row"><h3>键鼠绑定</h3><button data-option="keys">恢复默认按键</button></div>
          <small>选中动作后按新键，冲突时可交换。Esc 返回菜单。</small>${keyTable()}`
          }
        </div>
      </div>
    </div>
  </article>`
}

function captureKey(k, save) {
  const dialog = document.createElement('dialog')
  dialog.className = 'cs-capture'
  dialog.setAttribute('aria-label', '修改' + actions[k])
  dialog.innerHTML =
    '<h2>' +
    actions[k] +
    '</h2><p>原按键　' +
    keyName(k) +
    '</p><div role="status">按下新键，或在此处按鼠标键</div><footer><button type="button" data-cancel>取消</button><button type="button" data-swap hidden>交换按键</button></footer>'
  const events = new AbortController()
  const status = dialog.querySelector('[role=status]')
  const swap = dialog.querySelector('[data-swap]')
  function close() {
    events.abort()
    dialog.close()
    dialog.remove()
  }
  function commit(keys) {
    saveBindings(keys)
    close()
    save()
  }
  function record(code) {
    swap.hidden = true
    try {
      const { other, keys } = assignment(bindings, k, code)
      if (!other) return commit(keys)
      status.textContent =
        codeName(code) + ' 已用于「' + actions[other] + '」。交换后该动作改为 ' + keyName(k) + '。'
      swap.hidden = false
      swap.onclick = () => commit(keys)
    } catch (e) {
      status.textContent = e.message
    }
  }
  const options = { capture: true, signal: events.signal }
  window.addEventListener(
    'keydown',
    (e) => {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (e.code === 'Escape') return close()
      if (!e.repeat && !e.metaKey && !e.altKey && !e.isComposing) record(e.code)
    },
    options,
  )
  dialog.addEventListener('contextmenu', (e) => e.preventDefault())
  dialog.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button') || e.pointerType !== 'mouse') return
    e.preventDefault()
    record('Mouse' + e.button)
  })
  dialog.querySelector('[data-cancel]').onclick = close
  dialog.oncancel = close
  document.body.append(dialog)
  dialog.showModal()
  return close
}
export function bindSettings(root, { info, sound, changed = () => {} }) {
  let dismiss
  function update(redraw = true) {
    const prefs = preferences()
    sound.volume(prefs.volume)
    changed(prefs)
    if (!redraw) return
    const host = root.querySelector('.cs-panel')
    if (!host) return
    const offset = host.querySelector('.cs-body').scrollTop
    host.outerHTML = settingsView(root.id === 'online-panel')
    root.querySelector('.cs-body').scrollTop = offset
  }
  root.addEventListener('input', (e) => {
    const t = e.target
    if (!t.dataset.setting) return
    try {
      savePreference(t.dataset.setting, t.valueAsNumber)
      t.nextElementSibling.textContent = t.value
      update(false)
    } catch {
      info('无法保存本机设置')
      update()
    }
  })
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('.cs-panel button')
    if (!b) return
    const { deviceMode, quality, rebind, option } = b.dataset
    try {
      if (quality) {
        if (b.getAttribute('aria-pressed') === 'true') return
        savePreference('quality', Number(quality))
        update()
        return
      }
      if (deviceMode) {
        applyDevice(deviceMode)
        update()
        return
      }
      if (rebind) {
        dismiss = captureKey(rebind, update)
        return
      }
      if (option === 'layout') {
        dismiss = editLayout()
        return
      }
      if (option === 'fullscreen') {
        if (document.fullscreenElement) await document.exitFullscreen()
        else await document.documentElement.requestFullscreen()
        return
      }
      if (option === 'keys') {
        saveBindings()
        update()
      }
      if (option === 'reset') {
        savePreference()
        update()
      }
    } catch {
      info('操作失败，请检查浏览器权限')
    }
  })
  return () => {
    dismiss?.()
    dismiss = null
  }
}
