import { writeFileSync } from 'node:fs'
import { chapters, media, output } from './chapters.mjs'
let offset = 0
const cuts = chapters.map((part) => {
  const start = offset
  offset += part.duration / 1000
  return { ...part, start, end: offset }
})
const paths = Object.fromEntries(
  Object.entries(media).map(([key, name]) => [key, './' + output + '/' + name]),
)
writeFileSync(
  '动作手感对照.html',
  `<!DOCTYPE html>
<html lang="zh-CN"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark">
<title>检视与换弹 · 随时随地搜打撤</title>
<style>
*{box-sizing:border-box}
:root{font:15px/1.5 "PingFang SC","Microsoft YaHei",system-ui,sans-serif;background:#0c1115;color:#edf5f6;--mint:#91efd0;--line:#2b363d;--muted:#9baeb7;--mono:ui-monospace,"SF Mono",Menlo,monospace}
body{margin:0;min-height:100dvh;background:radial-gradient(90% 52% at 12% 0,#1e3139aa,transparent) no-repeat}
main{max-width:1820px;margin:0 auto;width:94%;padding:clamp(14px,3.6vh,44px) 0 26px}
header,nav,.bar,.details,.status,.select,.chips,.tools,a,.keys,.brand,button{display:flex;align-items:center}
header,.bar,.details,nav{justify-content:space-between;gap:14px}
.brand{gap:14px;color:#b6c8d0;font-size:14px;font-weight:600;letter-spacing:.09em}
.sigil{width:34px;height:30px;color:var(--mint);margin-right:-6px}
h1{margin:0;font-size:clamp(20px,2.1vw,32px);line-height:1.45;font-weight:650;letter-spacing:.03em;color:#f0f6f7}
.brand .line{height:18px;width:1px;background:#465a64}
a{color:var(--mint);text-decoration:none;font-size:14px;gap:6px}
a:hover{text-decoration:underline}
nav{margin:24px 0 12px;flex-wrap:wrap-reverse}
button,select{font:inherit;color:inherit;cursor:pointer;background:none;border:0;padding:0;justify-content:center;gap:6px;white-space:nowrap}
button{min-height:34px;padding:6px 10px;border-radius:4px}
button:hover{background:#2c3941}button:active{transform:translateY(1px)}
:focus-visible{outline:2px solid var(--mint);outline-offset:3px}
.chips{gap:clamp(7px,1.5vw,26px)}
.chips button{border-radius:0;padding:8px 2px;font-weight:550;color:#b7c6cc;border-bottom:2px solid transparent}
.chips button:hover{color:white;background:none}
.chips button[aria-pressed=true]{color:var(--mint);border-color:currentColor}
.chips small{font:12px var(--mono);opacity:.7}
.select{background:#0d1418;padding:3px;border:1px solid var(--line);border-radius:7px}
.select button{min-height:29px;font-size:14px;padding:5px clamp(12px,1.4vw,21px);color:#acbdc5}
.select button[aria-pressed=true]{background:var(--mint);color:#122321;font-weight:650}
.deck{overflow:hidden;border:1px solid var(--line);border-radius:8px;background:#141d23}
.stage{position:relative;width:100%;margin:auto;background:#080d11;display:grid;place-items:center;cursor:pointer}
video{display:block;object-fit:contain;width:100%;max-height:calc(100dvh - 320px);min-height:170px;aspect-ratio:16/9}
.pair video{aspect-ratio:2560/900}
.deck:fullscreen{border:0;border-radius:0;display:flex;flex-direction:column;justify-content:center;background:#060b0e}
.deck:fullscreen video{max-height:calc(100dvh - 108px)}
.deck:fullscreen .stage{flex:1}
#error{padding:32px;color:#ffbeab}
.panel{padding:12px 19px 9px}
.rail{position:relative;height:18px;display:flex;align-items:center;--p:0%;--m:50%}
.rail:before{content:"";width:100%;position:absolute;height:4px;border-radius:5px;background:linear-gradient(90deg,var(--mint) var(--p),#40505a var(--p))}
.rail:after{content:"";position:absolute;top:3px;left:var(--m);height:12px;width:2px;background:#efc794;pointer-events:none}
input[type=range]{-webkit-appearance:none;appearance:none;background:transparent;z-index:1;cursor:ew-resize;position:relative;height:22px;width:100%;margin:0;accent-color:var(--mint)}
input[type=range]::-webkit-slider-thumb{appearance:none;width:14px;height:14px;background:#e3fff6;border:2px solid #84d8b7;box-shadow:0 1px 5px #0008;border-radius:50%}
.bar{padding-top:4px;flex-wrap:wrap;gap:5px}
.tools{gap:3px}
.tools button{color:#d7e2e6;padding:7px 10px}
.tools button:hover{color:white}
.tools button[aria-pressed=true]{color:var(--mint);background:#203734}
.tools button:first-child{margin-left:-6px}
svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linejoin:round;stroke-linecap:round}
#play{color:var(--mint)}
#play svg{width:24px;height:24px;fill:currentColor;stroke:none}
#clock{font:13px var(--mono);letter-spacing:.03em;color:#c7d8e0;margin-left:12px}
#jump{font-size:14px;color:#ecd2ac}
select{font:14px var(--mono);background:#202d35;border-radius:4px;padding:6px 9px;margin:0 6px}
.details{padding:20px 0 16px;flex-wrap:wrap}
#hint{font-size:16px;margin:0;color:#d9e4e8}
.status{gap:10px;color:#a7bdc6;font-size:13px}
.light{height:7px;width:7px;border-radius:50%;background:var(--mint)}
.keys{border-top:1px solid var(--line);padding-top:15px;gap:17px;color:#8fa4b0;font-size:13px;flex-wrap:wrap}
kbd{font:12px var(--mono);border:1px solid #39464d;background:#182329;border-radius:4px;padding:2px 6px;margin-right:4px;color:#c5d7dc}
.keys a{margin-left:auto;font-size:13px;color:#aeccd2}
[hidden]{display:none!important}
@media(max-width:820px){main{width:96%}nav{gap:12px}.chips{width:100%;justify-content:space-between;gap:5px}.chips button{font-size:14px}.panel{padding:8px 10px}.tools button{padding:6px}.details{padding:14px 0}.keys,.brand .line,.brand>span{display:none}video{max-height:none}}
@media(max-width:520px){.chips small{display:none}.select{width:100%}.select button{flex:1}.brand{gap:10px}.bar{justify-content:center}.tools{flex:1;justify-content:space-around}.status{font-size:12px}#clock{margin:0;font-size:12px}#hint{font-size:14px}.stage{min-height:0}.pair video{min-height:0}nav{margin:17px 0 8px}.sigil{width:26px;flex-shrink:0}.tools button{font-size:14px}#jump{font-size:13px}h1{font-size:19px}}
.stack{display:none}
@media(max-width:680px) and (orientation:portrait){
  .pair .stage{padding:5px;background:#141d23}
  .pair video{pointer-events:none;opacity:0;position:absolute;inset:0;min-height:0;width:100%;height:100%}
  .pair .stack{display:grid;width:100%;gap:6px}
  .stack>div{position:relative;overflow:hidden;border-radius:3px}
  .stack canvas{display:block;width:100%;height:auto;aspect-ratio:16/9}
  .stack b{position:absolute;bottom:7px;left:7px;padding:3px 7px;background:#081017d9;border-left:3px solid #c7d8e0;font-size:12px;font-weight:600}
  .stack>div:last-child b{border-color:var(--mint);color:var(--mint)}
  .deck:fullscreen .stack{max-width:calc((100dvh - 156px)*.8889)}
  .pair:has(video[hidden]) .stack{display:none}
}
@media(max-height:760px) and (min-width:821px){
  main{padding:15px 0 12px}nav{margin-top:14px}.details{padding:12px 0}.keys{padding-top:10px}
}
</style></head><body><main>
<header><div class="brand"><svg class="sigil" viewBox="0 0 36 32"><path stroke-width="3" d="M3 24 15 4h16L19 24H8m6-9h14l-7 12H10"/></svg><span>随时随地搜打撤</span><i class="line"></i><h1>检视与换弹</h1></div>
<a href="./随时随地搜打撤.html">打开游戏 <svg viewBox="0 0 24 24"><path d="M6 18 18 6m-11 0h11v11"/></svg></a></header>
<nav aria-label="录像"><div class="chips" id="chapters">${cuts.map((c, i) => '<button data-index="' + i + '"><small>0' + (i + 1) + '</small>' + c.label + '</button>').join('')}</div>
<div class="select" id="modes"><button data-mode="before">调整前</button><button data-mode="pair">左右对照</button><button data-mode="after">本次调整</button></div></nav>
<section class="deck pair" id="deck">
<div class="stage"><video id="film" preload="auto" playsinline aria-label="训练场实机录像"></video><div class="stack"><div><canvas width="960" height="540" id="oldView"></canvas><b>调整前</b></div><div><canvas width="960" height="540" id="newView"></canvas><b>本次调整</b></div></div><div id="error" hidden>未找到录像。请将此页面和「实机截图」文件夹放在一起。</div></div>
<div class="panel">
<div id="rail" class="rail"><input type="range" min="0" step="1" id="scrub" aria-label="当前片段进度" value="0"></div>
<div class="bar"><div class="tools">
<button id="play" aria-label="播放" title="空格播放或暂停"><svg viewBox="0 0 24 24"><path id="glyph" d="M6 4v16l14-8z"/></svg></button>
<button id="prev" aria-label="上一帧" title="上一帧"><svg viewBox="0 0 24 24"><path d="M5 5v14m14 0L9 12l10-7z"/></svg></button>
<button id="next" aria-label="下一帧" title="下一帧"><svg viewBox="0 0 24 24"><path d="M19 5v14M5 5l10 7-10 7z"/></svg></button>
<output id="clock">0.00 / 5.80 s</output></div>
<div class="tools"><button id="jump"></button>
<button id="repeat" aria-pressed="false" title="循环播放本段"><svg viewBox="0 0 24 24"><path d="M7 6h13l-3-3m3 3-3 3M4 9v1m13 8H4l3 3m-3-3 3-3m13 0v-1M4 10a4 4 0 0 1 4-4m12 8a4 4 0 0 1-4 4"/></svg>循环</button>
<select id="speed" aria-label="播放速度"><option value=".25">0.25×</option><option value=".5">0.5×</option><option value="1" selected>1×</option><option value="1.5">1.5×</option></select>
<button id="sound" title="打开或关闭原声">原声</button>
<button id="screen" title="全屏" aria-label="全屏"><svg viewBox="0 0 24 24"><path d="M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5"/></svg></button></div></div>
</div></section>
<div class="details"><p id="hint"></p><div class="status"><i class="light"></i><span id="source"></span> · 60 FPS · 实机录制</div></div>
<footer class="keys"><span><kbd>空格</kbd>播放或暂停</span><span><kbd>←</kbd><kbd>→</kbd>逐帧</span><span><kbd>1</kbd>至 <kbd>4</kbd>切换片段</span><a id="direct" href="">单独打开录像 ↗</a></footer>
</main>
<script>
const cuts=${JSON.stringify(cuts)}, paths=${JSON.stringify(paths)}
const $=id=>document.getElementById(id)
const v=$('film'),parts=[...document.querySelectorAll('[data-index]')],modes=[...document.querySelectorAll('[data-mode]')]
const small=matchMedia('(max-width:680px) and (orientation:portrait)')
const oldView=$('oldView').getContext('2d',{alpha:false}),newView=$('newView').getContext('2d',{alpha:false})
function stackFrame(){
  if(!small.matches||v.dataset.mode!=='pair'||v.readyState<2||v.videoWidth!==2560)return
  oldView.drawImage(v,24,125,1248,702,0,0,960,540)
  newView.drawImage(v,1288,125,1248,702,0,0,960,540)
}
function videoFrame(){
  stackFrame()
  v.requestVideoFrameCallback(videoFrame)
}
if(v.requestVideoFrameCallback)v.requestVideoFrameCallback(videoFrame)
v.addEventListener('loadeddata',stackFrame)
v.addEventListener('seeked',stackFrame)
small.addEventListener('change',stackFrame)
const fps=60,total=cuts.at(-1).end
const notes=[
  '可对照远处的屋檐，看手部转向时视线跟随的幅度。',
  '注意左手停下、接触声响起和镜头回落的先后。',
  '主重拍后还有一次轻回弹。两版动作总长均为 2.25 秒。',
  '经过蓝色集装箱时，留意袖口随步态的变化。'
]
let part=0,repeat=false,generation=0,seekTarget=null,loopSeeking=false
// Land inside the intended video frame. Exact frame boundaries can round
// down when the browser converts seconds to the MP4 time scale.
const frameTime=t=>(Math.floor(Math.max(0,t)*fps+1e-5)+.2)/fps
const elapsed=()=>Math.max(0,Math.min(cuts[part].end-cuts[part].start,v.currentTime-cuts[part].start))
function showCut(i){
  part=i
  parts.forEach((b,k)=>b.setAttribute('aria-pressed',k===i))
  const c=cuts[i]
  $('hint').textContent=notes[i]
  $('jump').textContent='定位'+c.focus
  $('scrub').max=Math.round(c.duration*.06)-1
  $('rail').style.setProperty('--m',(100*(.55+c.mark)/(c.end-c.start))+'%')
}
function sync(){
  if(!v.seeking&&seekTarget===null&&v.readyState>=1){
    if(repeat && !v.paused && !loopSeeking && v.currentTime>=cuts[part].end-0.008){
      loopSeeking=true
      v.currentTime=cuts[part].start
    }else if(!repeat){
      const next=cuts.findLastIndex(c=>v.currentTime+1e-6>=c.start)
      if(next>=0&&next!==part)showCut(next)
    }
  }
  const t=Math.min(cuts[part].duration/1000,Math.round(elapsed()*fps)/fps)
  $('clock').textContent=t.toFixed(2)+' / '+(cuts[part].duration/1000).toFixed(2)+' s'
  const s=$('scrub')
  s.value=Math.round(t*fps)
  $('rail').style.setProperty('--p',(100*s.value/s.max)+'%')
}
function loop(){
  sync()
  if(!v.requestVideoFrameCallback)stackFrame()
  if(!v.paused)requestAnimationFrame(loop)
}
function ui(){
  $('play').setAttribute('aria-label',v.paused?'播放':'暂停')
  $('glyph').setAttribute('d',v.paused?'M6 4v16l14-8z':'M6 4h4v16H6zM14 4h4v16h-4z')
  sync()
}
function play(){
  if(v.ended||v.currentTime>=total-.01)v.currentTime=repeat?cuts[part].start:0
  v.play().catch(()=>ui())
}
function toggle(){if(v.paused)play();else v.pause()}
function version(mode){
  if(v.dataset.mode===mode)return
  const t=seekTarget??v.currentTime,wasPlaying=!v.paused
  const gen=++generation
  v.pause()
  v.dataset.mode=mode
  modes.forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode))
  $('deck').classList.toggle('pair',mode==='pair')
  $('source').textContent=mode==='before'?'调整前原声':'新版原声'
  $('direct').href=paths[mode]
  $('error').hidden=true
  v.hidden=false
  seekTarget=t
  v.onloadedmetadata=()=>{
    if(gen!==generation)return
    const now=seekTarget??t
    seekTarget=null
    v.currentTime=frameTime(Math.min(now,total-.015))
    v.playbackRate=+$('speed').value
    if(wasPlaying)play()
    sync()
  }
  v.src=paths[mode]
  v.load()
}
function seek(t){
  loopSeeking=false
  const to=frameTime(Math.min(total-1/fps,Math.max(t,0)))
  if(v.readyState<1)seekTarget=to
  else v.currentTime=to
  sync()
}
function step(n){
  v.pause()
  const c=cuts[part]
  const frame=Math.max(0,Math.min(+$('scrub').max,Math.round(elapsed()*fps)+n))
  seek(c.start+frame/fps)
}
function choose(i){
  showCut(i)
  seek(cuts[i].start)
  play()
}
v.addEventListener('play',()=>{ui();requestAnimationFrame(loop)})
v.addEventListener('pause',ui)
v.addEventListener('seeked',()=>{loopSeeking=false;sync()})
v.addEventListener('ended',()=>{if(repeat){seek(cuts[part].start);play()}else ui()})
v.addEventListener('error',()=>{v.hidden=true;$('error').hidden=false})
document.querySelector('.stage').onclick=toggle
$('play').onclick=toggle
$('prev').onclick=()=>step(-1)
$('next').onclick=()=>step(1)
$('jump').onclick=()=>{
  v.pause()
  seek(cuts[part].start+Math.round((.55+cuts[part].mark+.025)*fps)/fps)
}
$('repeat').onclick=()=>{repeat=!repeat;$('repeat').setAttribute('aria-pressed',repeat)}
$('sound').onclick=()=>{
  v.muted=!v.muted
  $('sound').textContent=v.muted?'静音':'原声'
  $('sound').setAttribute('aria-label',v.muted?'打开原声':'静音')
}
$('speed').onchange=e=>v.playbackRate=+e.target.value
$('scrub').oninput=e=>{v.pause();seek(cuts[part].start+e.target.value/fps)}
$('screen').onclick=async()=>{
  if(document.fullscreenElement)await document.exitFullscreen()
  else if($('deck').requestFullscreen)await $('deck').requestFullscreen()
  else v.webkitEnterFullscreen?.()
}
parts.forEach((b,i)=>b.onclick=()=>choose(i))
modes.forEach(b=>b.onclick=()=>version(b.dataset.mode))
window.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||e.target.matches('input,select'))return
  if(e.key===' '){e.preventDefault();toggle()}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1)}
  if(/^[1-4]$/.test(e.key))choose(+e.key-1)
})
showCut(0)
version('pair')
</script></body></html>`,
)
