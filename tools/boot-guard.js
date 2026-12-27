// Keep a recovery path even if this WebView cannot parse the main module.
;(function () {
  var canvas = document.getElementById('world')
  var panel
  var seq = 512
  function mark(stage) {
    try {
      if (!window.spillwayVisit || seq < 500) return
      fetch('__BEHAVIOR_API__', {method:'POST',credentials:'omit',keepalive:true,
        headers:{'Content-Type':'application/json'},body:JSON.stringify({
          page:window.spillwayVisit,device:matchMedia('(pointer: coarse)').matches?'mobile':'desktop',
          events:[{seq:seq--,stage:stage,mode:'',game:'',reason:'',elapsed:Math.round(performance.now())}]
        })}).catch(function(){})
    } catch (_) {}
  }
  if (location.pathname === '/toy/anytime-zhou/index.html') {
    try {
      window.spillwayVisit = crypto.randomUUID()
      var route = new URL(window.location.href)
      var navFlag = false
      try {
        if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('zhou.nav.internal') === '1') {
          navFlag = true
          sessionStorage.removeItem('zhou.nav.internal')
        }
      } catch (_) {}
      var internal = navFlag || /^#(match=|duel$|cancelled$|stash$|kit(?:=[1-5])?$)/.test(route.hash) || /^\?(play|lobby|cancelled)$/.test(route.search)
      mark(internal ? 'resume' : 'open')
    } catch (_) {}
  }
  function show(reason) {
    mark(reason.indexOf('游戏程序') === 0 ? 'moduleError' : reason.indexOf('游戏启动') === 0 ? 'startupError' : 'graphicsError')
    if (!panel) {
      panel = document.createElement('div')
      panel.style.cssText = 'position:fixed;bottom:12%;left:5%;right:5%;z-index:2147483647;padding:16px;background:#162427;color:white;text-align:center;font:15px sans-serif'
      panel.appendChild(document.createElement('span'))
      var button = document.createElement('button')
      button.textContent = '重新加载'
      button.style.cssText = 'margin:10px;padding:9px;background:#74e1be;color:#10201f'
      button.onclick = function () { location.reload() }
      panel.appendChild(button)
      document.body.appendChild(panel)
    }
    panel.firstChild.textContent = reason
  }
  window.addEventListener('error', function (e) {
    if (e.target && e.target.id === 'toy-sdk') { e.target.dataset.failed = '1'; return }
    if (e.target && e.target.type === 'module') show('游戏程序下载失败，请检查网络')
    else if (e.error && !window.ready) show('游戏启动失败，请更新浏览器或 B站客户端后重试')
  }, true)
  canvas.addEventListener('webglcontextcreationerror', function () { show('无法启动 WebGL 2，请使用支持硬件加速的浏览器') })
  canvas.addEventListener('webglcontextlost', function (event) {
    if (canvas.dataset.retiring) return
    event.preventDefault()
    try { sessionStorage.setItem('zhou.graphics.retry', String(Date.now())) } catch (_) {}
    show('画面中断，正在尝试恢复。长时间未恢复可重新加载')
  })
  canvas.addEventListener('webglcontextrestored', function () {
    try { sessionStorage.removeItem('zhou.graphics.retry') } catch (_) {}
    if (panel) { panel.remove(); panel = null }
  })
})()
