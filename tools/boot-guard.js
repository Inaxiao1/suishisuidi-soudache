// Keep a recovery path even if this WebView cannot parse the main module.
;(function () {
  var canvas = document.getElementById('world')
  var panel
  function show(reason) {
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
  canvas.addEventListener('webglcontextlost', function () { if (!canvas.dataset.retiring) show('图形设备已中断，请关闭其他应用后重试') })
  canvas.addEventListener('webglcontextrestored', function () { if (panel) { panel.remove(); panel = null } })
})()
