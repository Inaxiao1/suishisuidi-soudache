import { lookHeader } from './branding.js'
import { items } from './cargo.js'
import { stock } from './outpost.js'
import { button as b, art, safe } from './planUI.js'
import {
  patterns,
  accents,
  lookOf,
  lookQuote,
  lookBook,
  saveLook,
  eraseLook,
  formatLook,
  parseLook,
  applyLook,
} from './livery.js'

const finishes = { prism: '棱镜', graphite: '石墨' }
const stars = (q) =>
  Array.isArray(q.finishStars) ? q.finishStars.filter((k) => Object.hasOwn(finishes, k)) : []
export function lookText(look) {
  const { finish, livery } = lookOf(look)
  return [finishes[finish], patterns[livery.pattern], accents[livery.accent]].join(' · ')
}

function choices(labels, axis, selected) {
  return (
    '<div class="paint-options">' +
    labels
      .map((label, i) =>
        b(
          'lo' + axis + '-' + i,
          '<i class="sample-' + axis + i + '"></i><span>' + label + '</span>',
          selected === i ? 'selected' : '',
          false,
          label,
        ),
      )
      .join('') +
    '</div>'
  )
}

export function studio({ lo, q }) {
  const view = lo.studio,
    { finish, livery } = view,
    equipped = lookText(q) === lookText(view)
  const bill = lookQuote(q, view),
    starred = stars(q).includes(finish)
  const costs = Object.entries(bill.cost)
    .map(([id, n]) => items[id][0] + ' ×' + n)
    .join('　')
  const headline = bill.unlocked ? '已解锁，可随时更换' : (bill.ready ? '首次解锁　' : '尚缺材料　') + costs
  const toggle = b(
    'loStar',
    starred ? '★' : '☆',
    'lo-outline' + (starred ? ' starred' : ''),
    false,
    starred ? '取消收藏底色' : '收藏底色',
  )
  const cards = Object.entries(finishes)
    .map(([key, name]) =>
      b(
        'loFinish-' + key,
        '<i></i><span><b>' +
          name +
          (stars(q).includes(key) ? ' ★' : '') +
          '</b><small>' +
          (key === 'prism' ? '偏光渐变' : '深灰哑光') +
          '</small></span>',
        'lo-finish ' + key + (key === finish ? ' selected' : ''),
      ),
    )
    .join('')
  return `<section class="lo-studio">
 <div class="orbit" data-orbit title="拖动旋转 · 滚轮缩放 · 双击复位"></div>
 <div class="lo-studio-top">
 <div><div class="overline">随时随地搜打撤</div><h2>外观工坊</h2></div>
 <div class="lo-line">${b('loView-item', '单品展示', view.role ? '' : 'active')}${b('loView-role', '干员预览', view.role ? 'active' : '')}</div>
 <div class="paint-toolbar">${b('loPaintBook', '涂装方案　' + lookBook(q).length + ' 套，共 5 套')}${b('loPaintSave', '＋ 保存')}${b('loPaintShare', '分享')}${b('loPaintImport', '导入')}${b('loLeave', '返回配装 <kbd>Esc</kbd>', 'lo-outline')}</div>
 </div>
 <div class="lo-studio-bottom">
 <div class="lo-line"><strong>${lookText(view)}</strong><span class="space"></span><small>${headline}</small>
 ${b('loFlip', view.role ? '转身' : '翻面', 'lo-outline')}${b('loSpin', view.auto ? '停止旋转' : '自动旋转', 'lo-outline')}${b('loReset', '复位', 'lo-outline')}</div>
 <div class="lo-line paint-palette">
 <div><small>底色</small><div class="lo-line">${cards}${toggle}</div></div>
 <div><small>纹样</small>${choices(patterns, 'Pattern', livery.pattern)}</div>
 <div><small>点缀</small>${choices(accents, 'Accent', livery.accent)}</div>
 <div class="paint-actions">
 ${b('loPaintLink', '加入配装清单', 'lo-outline')}
 ${b('loWear', equipped ? '使用中' : bill.unlocked ? '应用外观' : bill.ready ? '解锁并应用' : '查看所需材料', 'op-go', equipped)}
 </div>
 </div></div></section>`
}

export function paintDialog({ lo, q }) {
  const view = lo.studio,
    d = lo.dialog,
    book = lookBook(q),
    entry = book[d.i],
    bill = lookQuote(q, view)
  let title,
    body,
    submit = '',
    primary = 'loConfirm',
    close = '取消'
  switch (d.type) {
    case 'paintUnlock':
      title = '永久解锁 ' + lookText(view)
      body =
        '<p>仅改变外观。解锁后可反复使用，行动失败也会保留。</p><div class="lo-receipt">' +
        Object.entries(bill.cost)
          .map(
            ([id, n]) =>
              '<div>' +
              art(id) +
              '<span>' +
              items[id][0] +
              ' × ' +
              n +
              '</span><small>未锁库存 ' +
              stock(q, id) +
              '</small><b>' +
              (stock(q, id) >= n ? '已备齐' : '缺 ' + (n - stock(q, id))) +
              '</b></div>',
          )
          .join('') +
        '</div><p>只消耗仓库内未锁定的材料，优先使用绑定品，可能用到预留物资。</p>'
      if (bill.ready) submit = '确认消耗并应用'
      else {
        body += '<p>可先保存设计，之后从行动中带回材料，或在交易所采购。</p>'
        close = '返回设计'
      }
      break
    case 'paintBook':
      title = '涂装方案　' + book.length + ' 套，共 5 套'
      body = book.length
        ? '<div class="lo-library">' +
          book
            .map(
              (look, i) =>
                '<div>' +
                b(
                  'loPaintPick-' + i,
                  '<span><b>' +
                    safe(look.name) +
                    '　›</b><small>' +
                    lookText(look) +
                    (lookQuote(q, look).unlocked ? '' : '　待解锁') +
                    '</small></span>',
                  'lo-open',
                ) +
                b('loPaintRename-' + i, '改名', 'lo-minor') +
                b('loPaintErase-' + i, '删除', 'lo-danger') +
                '</div>',
            )
            .join('') +
          '</div>'
        : '<p>调整底色、纹样和点缀后，点击「保存」。尚未解锁的设计也可储存。</p>'
      close = '返回'
      break
    case 'paintSave':
    case 'paintRename': {
      const saving = d.type === 'paintSave'
      title = saving ? '保存涂装方案' : '方案改名'
      const value = d.value ?? (saving ? view.name || '涂装 ' + (book.length + 1) : entry.name)
      body =
        '<label for="lo-data">方案名称（最多 16 个字符）</label><input id="lo-data" type="text" maxlength="16" autocomplete="off" value="' +
        safe(value) +
        '"><p>' +
        lookText(saving ? view : entry) +
        '。保存不消耗物资。</p>'
      if (saving && book.length === 5)
        body +=
          '<p>请选择一个位置替换。</p><div class="lo-targets">' +
          book
            .map((p, i) => b('loPaintTarget-' + i, safe(p.name), 'lo-outline' + (i === d.i ? ' starred' : '')))
            .join('') +
          '</div>'
      if (saving && entry) body += b('loPaintUpdate', '更新「' + safe(entry.name) + '」', 'lo-outline')
      submit = saving ? (book.length < 5 ? '另存为新方案' : '') : '确认改名'
      break
    }
    case 'paintDelete':
      title = '删除涂装方案'
      body = '<p>确认删除「' + safe(entry.name) + '」？已解锁的外观和配装清单将保留。</p>'
      submit = '确认删除'
      break
    case 'paintImport':
      title = '导入涂装方案'
      body =
        '<label for="lo-data">粘贴完整涂装方案</label><textarea id="lo-data" rows="5" maxlength="512" spellcheck="false" placeholder="' + lookHeader + '"></textarea><p>导入仅预览设计，解锁需自行收集材料。</p>'
      submit = '导入预览'
      break
    case 'paintShare':
      title = '分享涂装方案'
      body =
        '<label for="lo-data">在另一份游戏的外观工坊中导入以下文字。</label><textarea id="lo-data" rows="5" readonly>' +
        safe(formatLook(view.name || '我的涂装', view)) +
        '</textarea>'
      submit = '复制方案'
      primary = 'loCopy'
      close = '完成'
      break
    default:
      return null
  }
  return { title, body, submit, primary, close }
}

export function paintAction({ lo, q, draft }, a, raw, { done, repaint, info, open, element, fail, copyText }) {
  const v = lo.studio,
    i = Number(raw),
    d = lo.dialog,
    book = lookBook(q)
  const value = () => element('lo-data')?.value
  const setView = (look) => {
    Object.assign(v, lookOf(look))
    v.name = look.name
    v.index = look.index
    lo.dialog = null
    repaint()
  }
  switch (a) {
    case 'loLeave':
      lo.studio = null
      lo.dialog = null
      break
    case 'loFinish':
      if (Object.hasOwn(finishes, raw)) v.finish = raw
      break
    case 'loPattern':
      if (Number.isInteger(i) && patterns[i]) v.livery.pattern = i
      break
    case 'loAccent':
      if (Number.isInteger(i) && accents[i]) v.livery.accent = i
      break
    case 'loView':
      v.role = raw === 'role'
      v.auto = false
      break
    case 'loSpin':
      v.auto = !v.auto
      break
    case 'loStar': {
      const list = stars(q)
      q.finishStars = list.includes(v.finish) ? list.filter((k) => k !== v.finish) : [...list, v.finish]
      return done(q.finishStars.includes(v.finish) ? '底色已收藏' : '已取消收藏', 'menu')
    }
    case 'loWear': {
      if (!lookQuote(q, v).unlocked) return open('paintUnlock')
      if (applyLook(q, v)) return done('已应用「' + lookText(v) + '」', 'equip')
      return fail('外观不可用')
    }
    case 'loPaintLink':
      lo.draft = { ...draft, ids: [...draft.ids], look: lookOf(v) }
      lo.studio = null
      info('已加入清单，确认整备后生效')
      break
    case 'loPaintBook':
      return open('paintBook')
    case 'loPaintPick':
      if (book[i]) setView({ ...book[i], index: i })
      return
    case 'loPaintSave':
      return open('paintSave', v.index)
    case 'loPaintRename':
      if (book[i]) open('paintRename', i)
      return
    case 'loPaintErase':
      if (book[i]) open('paintDelete', i)
      return
    case 'loPaintShare':
      return open('paintShare')
    case 'loPaintImport':
      return open('paintImport')
    case 'loPaintTarget':
      if (d?.type !== 'paintSave' || !book[i]) return
      d.value = value()
      d.i = i
      break
    case 'loClose':
      if (d?.type === 'paintRename' || d?.type === 'paintDelete') return open('paintBook')
      lo.dialog = null
      break
    case 'loCopy':
      return copyText(info)
    case 'loConfirm':
    case 'loPaintUpdate': {
      if (!d) return
      if (d.type === 'paintImport') {
        const look = parseLook(value())
        if (!look) return fail('请粘贴完整的涂装方案。')
        setView(look)
        return info('方案已载入预览')
      }
      if (d.type === 'paintUnlock') {
        if (!applyLook(q, v, true)) return fail('材料不足，请先核对仓库。')
        lo.dialog = null
        return done('已永久解锁并应用', 'equip')
      }
      if (d.type === 'paintDelete') {
        if (!eraseLook(q, d.i)) return fail('方案已变更')
        if (v.index === d.i) {
          delete v.index
          delete v.name
        } else if (v.index > d.i) v.index--
        lo.dialog = { type: 'paintBook' }
        return done('已删除涂装方案')
      }
      if (d.type !== 'paintSave' && d.type !== 'paintRename') return
      const rename = d.type === 'paintRename',
        replace = rename || a === 'loPaintUpdate'
      const name = value()?.trim(),
        idx = replace ? d.i : book.length
      if (replace && !book[idx]) return fail('请先选择要替换的方案。')
      if (!saveLook(q, name, rename ? book[idx] : v, replace ? idx : undefined))
        return fail('请检查名称，使用 1 至 16 个字符，避免重名。')
      if (!rename || idx === v.index) {
        v.name = name
        v.index = idx
      }
      lo.dialog = rename ? { type: 'paintBook' } : null
      return done(rename ? '已更新方案名称' : '已保存涂装方案')
    }
    default:
      return
  }
  repaint()
}
