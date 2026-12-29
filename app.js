import { SAMPLE_BOOKS, SHELVES } from './js/books.js?v=1.5.0';
import { api, online, hasToken, setToken, store, whenLost } from './js/api.js?v=1.5.0';
import * as V from './js/voice.js?v=1.5.0';
import { dress } from './js/draw.js?v=1.5.0';

const C = window.SHORIN_CONFIG, $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ico = n => `<svg aria-hidden="true"><use href="#i-${n}"/></svg>`;
const shelfName = id => (SHELVES.find(s => s.id === id) || {}).name || '';
const VIS = { private: '非公開（自分だけ）', selected: '指定した会員', members: '登録会員', public: '全体（だれでも）' };
const S = { me: null, mine: [], books: [], marks: new Set(store.get('marks', [])), chat: [], mode: store.get('mode', C.DEFAULT_MODE), level: store.get('level', C.DEFAULT_LEVEL), cur: null, shop: null, view: store.get('view', 'genre') === 'member' ? 'member' : 'genre', page: 0, shelves: new Map(), max: 100, ready: false };
const PER = 12; // 店内の棚の数＝1ページに並ぶ会員の棚
const COLORS = [['#2c2723', '墨'], ['#25463f', '深緑'], ['#24365e', '紺'], ['#7a2a2a', 'えんじ'], ['#6b4a2a', '茶'], ['#f7eedb', '生成り']];

/* ---------- 小さな道具 ---------- */
let tt; function toast(m) { const t = $('#toast'); t.textContent = m; try { t.popover = 'manual'; if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); } catch (_) { /* 古いブラウザは通常表示 */ } t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 4200); }
const dlg = $('#dlg'), body = $('#dBody');
function open(title, html, wide) { dlg.classList.toggle('wide', !!wide); V.stopListening(); $('#dTitle').textContent = title; body.onclick = null; body.innerHTML = html; $('#dClose').hidden = locked(); body.scrollTop = 0; if (!dlg.open) dlg.showModal(); return body; }
$('#dClose').onclick = () => dlg.close(); // 欄外を押して閉じるのは、入力欄のない画面だけ（入力中の内容が消えないように）
let downOut = false; dlg.addEventListener('pointerdown', e => { downOut = e.target === dlg; });
dlg.addEventListener('click', e => { if (e.target === dlg && downOut && !body.querySelector('form')) dlg.close(); });
const locked = () => !!(S.me && S.me.mustChange); // 仮パスワードの変更が済むまでは閉じない
dlg.addEventListener('cancel', e => { if (locked()) e.preventDefault(); });
dlg.addEventListener('close', () => { V.stopListening(); if (locked()) dlg.showModal(); });
const say = (m, bad) => { const e = body.querySelector('.msg'); if (e) { e.textContent = m; e.classList.toggle('err', !!bad); e.scrollIntoView({ block: 'nearest' }); } else toast(m); };
async function busy(btn, label, fn) { const h = btn.innerHTML; btn.disabled = true; btn.textContent = label; try { return await fn(); } catch (e) { console.warn(e); say(e.message || 'うまくいきませんでした。', true); } finally { btn.disabled = false; btn.innerHTML = h; } }
const pw = (name, label, ac) => `<label class="f"><span>${label}</span><span class="pw"><input type="password" name="${name}" autocomplete="${ac}" required maxlength="100" autocapitalize="off" spellcheck="false"><button type="button" data-eye aria-label="パスワードを表示" aria-pressed="false">${ico('eye')}</button></span></label>`;
const mic = (html, id) => `<span class="mic">${html}<button type="button" data-mic="${id}" aria-label="音声で入力">${ico('mic')}</button></span>`;

document.addEventListener('click', e => {
  const eye = e.target.closest('[data-eye]');
  if (eye) { const i = eye.parentNode.querySelector('input'), show = i.type === 'password'; i.type = show ? 'text' : 'password'; eye.innerHTML = ico(show ? 'eyeoff' : 'eye'); eye.setAttribute('aria-label', show ? 'パスワードを隠す' : 'パスワードを表示'); eye.setAttribute('aria-pressed', show); return; }
  const m = e.target.closest('[data-mic]'); if (m) return speakInto(m);
  const g = e.target.closest('[data-open]'); if (g) { const b = S.books.find(x => x.id === g.dataset.open); if (b) { dlg.close(); showBook(b); } return; }
  const sh = e.target.closest('[data-shelf]'); if (sh) { dlg.close(); closeBook().then(() => goShelf(+sh.dataset.shelf)); return; }
  const go = e.target.closest('[data-go]'); if (go) { dlg.close(); if (GENRE.has(go.dataset.go)) setView('genre'); if (S.shop) S.shop.goTo(go.dataset.go); else shelves(); return; }
  const a = e.target.closest('[data-act]'); if (a && ACT[a.dataset.act]) ACT[a.dataset.act](a);
});

function speakInto(btn) {
  if (btn._v) { btn._v.stop(); return; }
  if (!V.canListen) return toast('このブラウザは音声入力に対応していません。Chrome か Safari をお使いください。');
  const el = document.getElementById(btn.dataset.mic), base = el.value;
  btn._v = V.listen({
    silence: C.VOICE_SILENCE_SECONDS,
    onText(t) { el.value = base + (base && el.tagName === 'TEXTAREA' ? '\n' : base ? ' ' : '') + t; el.dispatchEvent(new Event('input', { bubbles: true })); },
    onState(st, why) {
      const on = st === 'listening'; btn.classList.toggle('rec', on); btn.innerHTML = ico(on ? 'stop' : 'mic'); btn.setAttribute('aria-label', on ? '音声入力を止める' : '音声で入力');
      if (on) return toast('お話しください。間が空いても聞き続けます。もう一度押すと止まります。');
      btn._v = null; const m = { denied: 'マイクの使用が許可されていません。ブラウザの設定で許可してください。', nomic: 'マイクが見つかりません。', error: '音声入力を続けられませんでした。通信状態をご確認ください。', silence: '声が聞こえなかったので、音声入力を止めました。' }[why]; if (m) toast(m);
    }
  });
}

/* ---------- 本のデータ ---------- */
const imgs = new Map(); let queue = [], qt;
function getCover(b) { // 閲覧できる人にだけGASが渡す表紙画像を、まとめて取りに行く
  const k = b.id + b.stamp; if (imgs.has(k)) return imgs.get(k);
  const p = new Promise((ok, ng) => { queue.push({ id: b.id, ok, ng }); clearTimeout(qt); qt = setTimeout(flush, 60); }); imgs.set(k, p); p.catch(() => imgs.delete(k)); return p;
}
async function flush() {
  const q = queue; queue = [];
  for (let i = 0; i < q.length; i += 6) { const part = q.slice(i, i + 6); try { const r = await api('items.covers', { ids: part.map(x => x.id) }); part.forEach(x => { const d = r.covers[x.id]; if (!d) return x.ok(null); const im = new Image(); im.onload = () => x.ok(im); im.onerror = () => x.ok(null); im.src = d; }); } catch (e) { part.forEach(x => x.ng(e)); } }
}
async function load(got) {
  let items = []; if (online()) try { const d = got || await api('items.list'); items = d.items; S.ready = !!d.rental; S.req = d.myRequest || null; S.pending = d.pending || 0; S.sig = JSON.stringify(d); S.max = d.maxShelves || 100; S.shelves = new Map((d.shelves || []).map(x => [x.no, x])); } catch (e) { toast(e.message); }
  S.mine = items.filter(x => x.mine); S.books = [...items, ...(C.SHOW_SAMPLE_BOOKS ? SAMPLE_BOOKS : [])];
  stock();
}
/* ---------- 棚の見せ方（ジャンル / みんなの棚） ---------- */
const GENRE = new Set(SHELVES.map(s => s.id).filter(i => i !== 'event'));
const myShelf = () => [...S.shelves.values()].find(x => x.mine);
const pages = () => Math.ceil(S.max / PER); // 部屋の数
const onShelf = n => S.books.filter(b => b.shelfNo === n && b.type !== 'event');
const bayNo = () => { const m = S.shop && S.view === 'member' && /^bay(\d+)$/.exec(S.shop.node); return m ? S.page * PER + +m[1] + 1 : 0; };
function stock() { S.page = Math.max(0, Math.min(S.page, pages() - 1)); if (S.shop) S.shop.setBooks(S.books, { mode: S.view, page: S.page, shelves: S.shelves, max: S.max, me: !!S.me, wish: S.req && S.req.status === 'pending' && S.req.no }); where(); }
function setView(v) { if (v === S.view) return; S.view = v; store.set('view', v); if (S.shop && !S.shop.hero && /^bay/.test(S.shop.node)) S.shop.goTo('entrance'); stock(); }
function where() {
  $('#bMenu').classList.toggle('dot', S.pending > 0);
  const mem = S.view === 'member'; document.querySelectorAll('#view [data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === S.view)); $('#pager').hidden = !mem; if (!mem) return;
  const n = bayNo(), x = S.shelves.get(n), p = pages(); $('#pName').textContent = n ? `${n}番　${x ? x.open ? x.name + (x.closed && !x.mine ? '（時間外）' : '') : '準備中' : '空き棚'}` : `第${S.page + 1}室（${S.page * PER + 1}〜${Math.min(S.max, S.page * PER + PER)}番）`;
  $('#pPrev').disabled = n ? n <= 1 : S.page <= 0; $('#pNext').disabled = n ? n >= Math.min(S.max, p * PER) : S.page >= p - 1;
}
async function goShelf(n) {
  if (!(n >= 1 && n <= S.max)) return; const pg = Math.floor((n - 1) / PER), ch = S.view !== 'member' || pg !== S.page; S.view = 'member'; store.set('view', 'member'); S.page = pg; if (ch) stock();
  if (S.shop) await S.shop.goTo('bay' + (n - 1) % PER); else shelfInfo(n); where();
}
function step(d) { const n = bayNo(); if (n) return goShelf(n + d); S.page += d; stock(); }
const STATE = { on: '表示中', off: '時間外', soon: '開始前', ended: '期限切れ', paused: '停止中' };
const spot = n => { const i = (n - 1) % PER; return `第${Math.floor((n - 1) / PER) + 1}室 ${n}番（${['奥の壁・左', '奥の壁・中', '奥の壁・右', '右の壁・奥から1台目', '右の壁・奥から2台目', '右の壁・奥から3台目', '右の壁・奥から4台目', '右の壁・奥から5台目', '中央の表・左', '中央の表・右', '中央の裏・左', '中央の裏・右'][i]}）`; };
const term = x => (x.start || x.end) ? `${x.start ? dateText(x.start) : 'すぐ'} 〜 ${x.end ? dateText(x.end) : '期限なし'}` : '期限なし';
function shelfInfo(n) {
  const x = S.shelves.get(n); if (!x) return claim(n); if (!x.open) return toast('この棚は準備中です。'); const l = onShelf(n), rq = x.mine && S.req;
  const el = open(x.name, `<p style="margin-bottom:10px"><span class="tag">${n}番の棚</span>　${esc(x.owner)} さん</p>${x.intro ? `<p class="word" style="margin:0 0 14px">${esc(x.intro)}</p>` : ''}
  ${x.timed || x.closed ? `<div class="msg">${x.closed ? `<b>${x.mine ? 'いまは' + STATE[x.state] + 'のため、ほかの人には見えません。' : 'ただいま表示時間外です。'}</b><br>` : ''}表示：${esc(x.when)}${x.closed && x.next ? `<br>次は ${esc(x.next)}` : ''}</div>` : ''}
  ${x.mine ? `<p class="note" style="margin:0 0 10px">場所：${spot(n)}<br>期間：${term(x.sched)}</p>${rq && rq.status === 'pending' ? `<div class="msg">場所・期間の変更を申請中です（${rq.no ? rq.no + '番' : 'いまの場所'}、${term(rq)}）。</div>` : rq ? `<div class="msg err">変更の申請は見送られました。${esc(rq.note)}</div>` : ''}
  <div class="row" style="margin:0 0 14px"><button class="btn main sm" data-act="addBook">本を置く</button><button class="btn sm" data-act="shelfEdit">名前・表示時間</button><button class="btn sm" data-act="applyChange">場所・期間の変更を申請</button><button class="btn sm" data-act="mine">公開管理</button></div>` : ''}
  <div class="list">${l.map(row).join('') || (x.closed && !x.mine ? '' : '<p>まだ本がありません。</p>')}</div><div class="row"><button class="btn sm" id="ss">${ico('share')}この棚を共有</button></div>`);
  $('#ss').onclick = () => { const pub = l.filter(b => !b.mine || b.visibility === 'public').length; shareSheet({ title: x.name, text: `「${x.name}」${x.owner}さんの本棚です　書林`, url: base() + '?shelf=' + n, warn: x.closed ? `いまは表示時間外です。${x.next ? '次は ' + x.next + ' です。' : ''}` : x.mine && !pub ? '全体に公開した本がまだありません。相手には、その人に見せる設定の本だけが見えます。' : '', bad: x.mine && !l.some(b => b.visibility !== 'private') }); };
}

/* ---- 表示する時間の入力欄 ---- */
const WD = ['日', '月', '火', '水', '木', '金', '土'];
function schedForm(v = {}, withTerm = true) {
  const d = v.days || '', h = v.holiday || 'same', pre = !d && h === 'same' ? 'all' : d === '1,2,3,4,5' && h === 'hide' ? 'week' : d === '0,6' && h === 'show' ? 'off' : 'pick', on = d === '9' ? [] : d ? d.split(',') : WD.map((_, i) => String(i));
  return `${withTerm ? `<h3>期間</h3><div class="two"><label class="f"><span>開始日</span><input type="date" name="start" value="${esc(v.start)}"></label><label class="f"><span>終了日<em>空欄なら期限なし</em></span><input type="date" name="end" value="${esc(v.end)}"></label></div>` : ''}
  <h3>表示する日</h3><div class="seg">${[['all', '毎日'], ['week', '平日だけ'], ['off', '土日・祝日だけ'], ['pick', '曜日を選ぶ']].map(([k, t]) => `<label><input type="radio" name="pre" value="${k}" ${pre === k ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>
  <div data-pick><div class="seg days">${WD.map((t, i) => `<label><input type="checkbox" name="wd" value="${i}" ${on.includes(String(i)) ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div><label class="f"><span>祝日の扱い</span><select name="holiday">${[['same', '曜日どおり'], ['show', '祝日は、いつも表示する'], ['hide', '祝日は表示しない']].map(([k, t]) => `<option value="${k}" ${h === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
  <h3>表示する時間帯</h3><div class="seg"><label><input type="radio" name="allday" value="1" ${v.from ? '' : 'checked'}><span>終日</span></label><label><input type="radio" name="allday" value="0" ${v.from ? 'checked' : ''}><span>時間を決める</span></label></div>
  <div class="two" data-time><label class="f"><span>開始</span><input type="time" name="from" value="${esc(v.from || '10:00')}"></label><label class="f"><span>終了</span><input type="time" name="to" value="${esc(v.to || '18:00')}"></label></div><p class="note" data-time style="margin:-6px 0 12px">22:00〜02:00 のように、日をまたぐこともできます。時刻は日本時間です。</p>
  <label class="ck"><input type="checkbox" name="hide" ${v.hide === false ? '' : 'checked'}><span><b>時間外は、ジャンルの棚でも本を隠す</b><small>外すと、貸し棚は閉じても、公開中の本はジャンルの棚に並び続けます。</small></span></label>`;
}
function bindSched(f) { const u = () => { f.querySelector('[data-pick]').hidden = f.pre.value !== 'pick'; f.querySelectorAll('[data-time]').forEach(x => { x.hidden = f.allday.value === '1'; }); }; f.addEventListener('change', u); u(); }
function readSched(f) {
  const p = f.pre.value, all = f.allday.value === '1'; return { start: f.start ? f.start.value : undefined, end: f.end ? f.end.value : undefined, from: all ? '' : f.from.value, to: all ? '' : f.to.value, hide: f.hide.checked,
    days: p === 'all' ? [0, 1, 2, 3, 4, 5, 6] : p === 'week' ? [1, 2, 3, 4, 5] : p === 'off' ? [0, 6] : [...f.querySelectorAll('[name=wd]:checked')].map(x => +x.value), holiday: p === 'all' ? 'same' : p === 'week' ? 'hide' : p === 'off' ? 'show' : f.holiday.value };
}

/* ---- 見取り図 ---- */
const CELL = [[1, 1], [2, 1], [3, 1], [5, 1], [5, 2], [5, 3], [5, 4], [5, 5], [2, 4], [3, 4], [2, 3], [3, 3]]; // 列・行
function plan(room, max, cell) { // cell(n) → { cls, sub, title, off }
  return `<div class="plan"><i class="win">窓</i><i class="door">入口</i>${CELL.map(([c, w], i) => { const n = room * PER + i + 1; if (n > max) return ''; const k = cell(n); return `<button type="button" data-no="${n}" class="${k.cls || ''}" style="grid-area:${w}/${c}" ${k.off ? 'disabled' : ''} title="${esc(k.title || '')}" aria-label="${esc(`${n}番 ${k.title || ''}`)}"><b>${n}</b>${k.sub ? `<small>${k.sub}</small>` : ''}</button>`; }).join('')}</div>`;
}
/** 場所えらび。used: 使用中の番号, own: 自分の番号 */
function picker(box, { used, own = 0, value = 0, any = true, max = S.max, swap = false }) {
  let v = value, room = Math.floor(((v || own || 1) - 1) / PER); const rooms = Math.ceil(max / PER);
  const draw = () => {
    box.innerHTML = `<div class="pk"><button type="button" class="btn sm" data-r="-1" ${room ? '' : 'disabled'} aria-label="前の部屋">＜</button><b>第${room + 1}室（全${rooms}室）</b><button type="button" class="btn sm" data-r="1" ${room < rooms - 1 ? '' : 'disabled'} aria-label="次の部屋">＞</button></div>${plan(room, max, n => { const o = used.has(n) && n !== own; return { off: o && !swap, cls: (o ? 'used' : 'free') + (n === v ? ' sel' : ''), sub: n === v ? o ? '入れ替え' : '選択中' : o ? '使用中' : n === own ? 'いまの棚' : '空き', title: o ? '使用中' : '空き' }; })}
    <p class="note">${v ? `<b>${spot(v)}</b> を選んでいます。` : any ? '場所はおまかせです。見取り図の番号を押すと指定できます。' : ''}${any && v ? ' <button type="button" class="lk" data-any>おまかせにする</button>' : ''}</p>`;
  };
  box.onclick = e => { const a = e.target.closest('[data-r]'), n = e.target.closest('[data-no]'); if (a) room += +a.dataset.r; else if (n) v = +n.dataset.no; else if (e.target.closest('[data-any]')) v = 0; else return; draw(); };
  draw(); return { get value() { return v; } };
}

const look = v => `<label class="f"><span>棚の名前</span><input name="name" maxlength="16" required value="${esc(v.name ?? S.me.nickname + 'の本棚')}"></label>
  <label class="f"><span>紹介</span>${mic(`<textarea name="intro" id="si" maxlength="200" style="min-height:80px" placeholder="例：旅と猫の本を集めています">${esc(v.intro)}</textarea>`, 'si')}</label><div class="f"><span>看板の色</span><div class="sws">${COLORS.map(([k, t]) => `<label title="${t}"><input type="radio" name="color" value="${k}" aria-label="${t}" ${k === (v.color || COLORS[0][0]) ? 'checked' : ''}><i style="background:${k}"></i></label>`).join('')}</div></div>`;
const readLook = f => ({ name: f.name.value, intro: f.intro.value, color: f.color.value });

/** 空き棚を押したとき・メニューから。申請がまだなら申請、申請中ならその内容 */
function claim(n = 0) {
  if (!S.me) return online() ? login('in', '貸し棚の申請には、ログインが必要です。') : toast('貸し棚は、GASを設定すると使えます（いまは見本モードです）。'); if (!S.ready) return toast('貸し棚の申請は、GASを v1.4.0 に更新すると使えます。');
  const my = myShelf(); if (my) { if (n && n !== my.no) return apply(n); return shelfEdit(); }
  if (S.req && S.req.status === 'pending' && !n) return requestInfo(); apply(n);
}
function requestInfo() {
  const q = S.req; if (!q) return claim(); const wait = q.status === 'pending';
  const el = open('貸し棚の申請', `<div class="msg ${wait ? '' : 'err'}">${wait ? '管理者の承認を待っています。結果はメールでお知らせします。' : '今回の申請は見送られました。' + esc(q.note)}</div><p style="font:700 19px var(--serif)">${esc(q.name)}</p><dl class="facts" style="margin-top:8px"><dt>場所</dt><dd>${q.no ? spot(q.no) : 'おまかせ'}</dd><dt>期間</dt><dd>${term(q)}</dd><dt>表示</dt><dd>${esc(q.when)}</dd>${q.message ? `<dt>連絡</dt><dd>${esc(q.message)}</dd>` : ''}</dl>
  <div class="row"><button class="btn main sm" id="re">${wait ? '内容を直す' : 'もう一度申請する'}</button><button class="btn sm" id="cx">${wait ? '申請を取り下げる' : 'この表示を消す'}</button></div>`);
  $('#re').onclick = () => apply(q.no, q); $('#cx').onclick = e => busy(e.currentTarget, '処理中…', async () => { await api('shelf.cancel'); await load(); dlg.close(); toast(wait ? '申請を取り下げました' : '消しました'); });
}
function apply(n = 0, v) {
  const my = myShelf(); v = v || S.req || (my ? { ...my.sched, name: my.name, intro: my.intro, color: my.color } : {});
  const el = open(my ? '場所・期間の変更を申請' : '貸し棚の利用申請', `<div class="msg">${my ? '管理者が承認すると切り替わります。それまでは、いまの棚をそのまま使えます。' : '管理者が承認すると使えるようになります。結果はメールでお知らせします。'}</div><form><h3>場所</h3><div id="pkb"></div>${my ? '' : '<h3>棚について</h3>'}<div ${my ? 'hidden' : ''}>${look(v)}</div>${schedForm(v)}
  <h3>管理者への連絡</h3><label class="f">${mic(`<textarea name="message" id="sm" maxlength="400" style="min-height:80px" placeholder="使いみちや希望があれば" aria-label="管理者への連絡">${esc(v.message)}</textarea>`, 'sm')}</label><button class="btn main" style="width:100%">申請する</button></form>`), f = el.querySelector('form'), used = new Set(S.shelves.keys());
  let w = n || (my ? my.no : v.no || 0); if (used.has(w) && !(my && my.no === w)) w = my ? my.no : 0; const pk = picker($('#pkb'), { used, own: my ? my.no : 0, value: w, any: !my }); bindSched(f);
  f.onsubmit = e => { e.preventDefault(); busy(f.querySelector('.main'), '送信中…', async () => { let r; try { r = await api('shelf.apply', { no: pk.value || undefined, ...readLook(f), ...readSched(f), message: f.message.value }); } catch (x) { if (x.code === 'SHELF') await load(); throw x; } await load(); dlg.close(); if (r.approved) { toast(`${r.no}番の棚を使えるようにしました（管理者のため承認は不要です）`); goShelf(r.no); } else toast('申請しました。承認されるとメールが届きます。'); }); };
}
function shelfEdit() {
  const my = myShelf(); if (!my) return claim(); const el = open('名前・表示時間', `<div class="msg"></div><form>${look(my)}${schedForm(my.sched, false)}<button class="btn main" style="width:100%;margin-top:8px">保存する</button></form><p class="note">場所：${spot(my.no)}　期間：${term(my.sched)}</p><div class="row"><button class="btn sm" data-act="applyChange">場所・期間の変更を申請</button><button class="btn sm" id="rel">棚を返す</button></div>`), f = el.querySelector('form'); bindSched(f);
  f.onsubmit = e => { e.preventDefault(); busy(f.querySelector('.main'), '保存中…', async () => { await api('shelf.save', { ...readLook(f), ...readSched(f) }); await load(); toast('保存しました'); shelfInfo(my.no); }); };
  const rel = $('#rel'); rel.onclick = () => { if (!rel.dataset.ok) { rel.dataset.ok = 1; rel.textContent = '本当に返す（本はジャンルの棚に残ります）'; rel.classList.add('main'); return; } busy(rel, '処理中…', async () => { await api('shelf.release'); await load(); dlg.close(); toast('棚を返しました。もう一度使うには申請が必要です。'); }); };
}

/* ---- お客さま用: 部屋ごとの一覧 ---- */
function enterRoom(i) { S.page = i; S.view = 'member'; store.set('view', 'member'); stock(); if (S.shop) S.shop.goTo('entrance'); setTimeout(where); }
function roomList(room = S.page) {
  if (online() && !S.ready) return toast('みんなの棚は、GASを v1.4.0 に更新すると使えます。');
  const nos = i => Array.from({ length: Math.min(PER, S.max - i * PER) }, (_, k) => i * PER + k + 1), opens = i => nos(i).filter(n => (S.shelves.get(n) || {}).open).length, my = myShelf();
  const kind = n => { const x = S.shelves.get(n); return !x ? ['free', '空き'] : !x.open ? ['paused', '準備中'] : x.closed ? [x.state === 'soon' ? 'soon' : 'off', STATE[x.state]] : ['on', '表示中']; };
  const line = n => { const x = S.shelves.get(n), [k, t] = kind(n); return `<button class="li" data-shelf="${n}"><span class="no s-${k}">${n}</span><div><b>${x && x.open ? esc(x.name) : t}</b><small>${x && x.open ? `${esc(x.owner)} さん　${onShelf(n).length ? onShelf(n).length + '冊' : ''}${x.timed ? `　${esc(x.when)}` : ''}${x.closed && x.next ? `　次は ${esc(x.next)}` : ''}` : k === 'free' ? S.me ? my ? '空いています' : '棚の前で、利用を申請できます' : '会員になると利用を申請できます' : 'まだ公開されていません'}</small></div>${x && x.open ? `<span class="tag t-${k}">${x === my ? 'わたしの棚' : t}</span>` : ''}</button>`; };
  const el = open('みんなの棚の一覧', `<label class="f"><span>棚の名前・持ち主・紹介でさがす（全室）</span><input id="rq" type="search" autocomplete="off"></label><div class="chips rm">${Array.from({ length: pages() }, (_, i) => `<button data-rm="${i}" aria-pressed="${i === room}">第${i + 1}室 <b>${opens(i)}</b></button>`).join('')}</div><div id="rb"></div>`, true), box = $('#rb');
  const draw = () => {
    const w = $('#rq').value.normalize('NFKC').split(/\s+/).map(fold).filter(Boolean); el.querySelectorAll('[data-rm]').forEach(b => b.setAttribute('aria-pressed', !w.length && +b.dataset.rm === room));
    if (w.length) { const l = [...S.shelves.values()].filter(x => x.open && w.every(q => fold(x.name + '|' + x.owner + '|' + x.intro).includes(q))).sort((p, q) => p.no - q.no); box.innerHTML = l.length ? `<div class="list">${l.map(x => line(x.no)).join('')}</div>` : '<p>見つかりませんでした。</p>'; return; }
    box.innerHTML = `<div class="split"><div><div class="pk"><button class="btn sm" data-mv="-1" ${room ? '' : 'disabled'} aria-label="前の部屋">＜</button><b>第${room + 1}室</b><button class="btn sm" data-mv="1" ${room < pages() - 1 ? '' : 'disabled'} aria-label="次の部屋">＞</button></div>${plan(room, S.max, n => { const x = S.shelves.get(n), [k, t] = kind(n); return { cls: 's-' + k, sub: x && x.open ? esc([...x.owner].slice(0, 4).join('')) : t, title: t + (x && x.open ? ` ${x.name}` : '') }; })}<button class="btn main" id="ent" style="width:100%;margin-top:10px">第${room + 1}室へ入る</button></div><div class="list">${nos(room).map(line).join('')}</div></div>`;
  };
  $('#rq').oninput = draw; el.onclick = e => { const a = e.target.closest('[data-rm]'), m = e.target.closest('[data-mv]'), n = e.target.closest('.plan [data-no]'); if (a) { room = +a.dataset.rm; $('#rq').value = ''; draw(); } else if (m) { room += +m.dataset.mv; draw(); } else if (n) { dlg.close(); goShelf(+n.dataset.no); } else if (e.target.closest('#ent')) { dlg.close(); enterRoom(room); } }; draw();
}

/* ---- 管理者: 貸し棚の管理 ---- */
let rentFilter = 'all';
async function rentals(msg = '') {
  if (!dlg.open || !dlg.classList.contains('wide')) open('貸し棚の管理', '<p>読み込んでいます…</p>', true); let d; try { d = await api('admin.rentals'); } catch (e) { return void (body.innerHTML = `<div class="msg err">${esc(e.message)}</div>`); }
  const by = new Map(d.shelves.map(x => [x.no, x])), wish = new Map(d.requests.filter(q => q.no).map(q => [q.no, q])), left = x => x.end ? Math.round((new Date(x.end) - new Date(d.today)) / 864e5) : 1e9, near = x => left(x) >= 0 && left(x) <= 14;
  const st = n => { const x = by.get(n); return x ? x.state : wish.has(n) ? 'wish' : 'free'; }, all = Array.from({ length: d.max }, (_, i) => i + 1), cnt = k => k === 'near' ? d.shelves.filter(near).length : all.filter(n => st(n) === k).length;
  const NAME = { ...STATE, wish: '申請あり', free: '空き', near: '14日以内に終了' }, hit = n => rentFilter === 'all' || (rentFilter === 'near' ? by.has(n) && near(by.get(n)) : st(n) === rentFilter), scroll = body.scrollTop;
  const el = open('貸し棚の管理', `<div class="msg">${esc(msg)}</div><p class="note" style="margin:0 0 10px">${dateText(d.today)}${d.holiday ? '・祝日' : ''} ${d.now} 現在　使用中 ${d.shelves.length} / ${d.max}台</p>
  <div class="chips">${['all', 'on', 'off', 'soon', 'near', 'ended', 'paused', 'wish', 'free'].map(k => `<button data-f="${k}" aria-pressed="${rentFilter === k}" class="c-${k}"><i></i>${k === 'all' ? 'すべて' : NAME[k]} <b>${k === 'all' ? d.max : cnt(k)}</b></button>`).join('')}</div>
  ${d.requests.length ? `<h3>承認待ちの申請（${d.requests.length}件）</h3><div class="cards">${d.requests.map(q => `<div class="manage"><span class="tag sel">${q.kind === 'change' ? '変更' : '新規'}</span> <b>${esc(q.name)}</b><br><small>${esc(q.owner)} さん（${esc(q.code)}）　本 ${q.books}冊</small><dl class="facts" style="margin:8px 0 0"><dt>場所</dt><dd>${q.kind === 'change' ? `${q.current}番 → ` : ''}${q.no ? spot(q.no) + (by.has(q.no) && q.no !== q.current ? ' <span class="tag bad">使用中</span>' : '') : 'おまかせ'}</dd><dt>期間</dt><dd>${term(q)}</dd><dt>表示</dt><dd>${esc(q.when)}</dd>${q.intro ? `<dt>紹介</dt><dd>${esc(q.intro)}</dd>` : ''}${q.message ? `<dt>連絡</dt><dd>${esc(q.message)}</dd>` : ''}</dl><div class="row"><button class="btn main sm" data-ok="${esc(q.id)}">承認する</button><button class="btn sm" data-ed="${esc(q.id)}">条件を変えて承認</button><button class="btn sm" data-ng="${esc(q.id)}">見送る</button></div></div>`).join('')}</div>` : '<p class="note">承認待ちの申請はありません。</p>'}
  <div class="mvh"><h3>見取り図</h3><button class="btn sm" id="mvb">棚を移動・入れ替え</button></div><p class="note" style="margin:0 0 10px">空いている棚を押すと、会員に割り付けできます。使用中の棚を押すと、設定を変えられます。</p><div id="mv" hidden></div><div class="rooms">${Array.from({ length: Math.ceil(d.max / PER) }, (_, i) => `<section><h4>第${i + 1}室</h4>${plan(i, d.max, n => { const x = by.get(n), k = st(n); return { cls: `s-${k}${x && near(x) ? ' near' : ''}${hit(n) ? '' : ' dim'}`, sub: x ? esc([...x.owner].slice(0, 4).join('')) : k === 'wish' ? '申請' : '', title: NAME[k] + (x ? ` ${x.name} ${x.owner}さん` : '') }; })}</section>`).join('')}</div>
  <h3>一覧</h3><div class="list">${all.filter(n => by.has(n) && hit(n)).map(n => { const x = by.get(n); return `<button class="li" data-no="${n}"><span class="no s-${x.state}">${n}</span><div><b>${esc(x.name)}</b><small>${esc(x.owner)} さん${x.stopped ? '（会員停止中）' : ''}　本 ${x.books}冊　${term(x)}${near(x) ? `　<b class="warn">あと${left(x)}日</b>` : ''}</small><small>${esc(x.when)}${x.state !== 'on' && x.next ? `　次は ${esc(x.next)}` : ''}</small></div><span class="tag t-${x.state}">${STATE[x.state]}</span></button>`; }).join('') || '<p>あてはまる棚はありません。</p>'}</div>`, true);
  body.scrollTop = msg ? 0 : scroll; const Q = i => d.requests.find(q => q.id === i), used = new Set(by.keys()), on = (s, f) => el.querySelectorAll(s).forEach(x => { x.onclick = () => f(x); });
  const done = async (r, t) => { await load(); await rentals(t + (r.mailed ? '結果をメールでお知らせしました。' : 'メールは送れませんでした。直接お知らせください。')); };
  on('[data-f]', x => { rentFilter = x.dataset.f; rentals(); });
  on('[data-ok]', x => busy(x, '承認中…', async () => { const r = await api('admin.decide', { id: x.dataset.ok, approve: true }); await done(r, `${r.no}番で承認しました。`); }));
  on('[data-ng]', x => { const q = Q(x.dataset.ng), e2 = open('申請を見送る', `<div class="msg"></div><p style="margin-bottom:12px"><b>${esc(q.name)}</b>（${esc(q.owner)} さん）</p><form><label class="f"><span>申請者へのひとこと</span><textarea name="note" maxlength="300" placeholder="理由や、別の案があれば"></textarea></label><div class="row"><button class="btn main">見送る</button><button type="button" class="btn" data-act="rentals">戻る</button></div></form>`), f = e2.querySelector('form'); f.onsubmit = e => { e.preventDefault(); busy(f.querySelector('.main'), '送信中…', async () => { const r = await api('admin.decide', { id: q.id, approve: false, note: f.note.value }); await done(r, '見送りにしました。'); }); }; });
  on('[data-ed]', x => { const q = Q(x.dataset.ed), e2 = open('条件を変えて承認', `<div class="msg"></div><p style="margin-bottom:8px"><b>${esc(q.name)}</b>（${esc(q.owner)} さん）</p><form><h3>場所</h3><div id="pkb"></div>${schedForm(q)}<label class="f" style="margin-top:14px"><span>申請者へのひとこと</span><textarea name="note" maxlength="300" style="min-height:76px"></textarea></label><div class="row"><button class="btn main">この条件で承認する</button><button type="button" class="btn" data-act="rentals">戻る</button></div></form>`), f = e2.querySelector('form'), ok = q.no && (!used.has(q.no) || q.no === q.current), pk = picker($('#pkb'), { used, own: q.current, value: ok ? q.no : q.current, max: d.max }); bindSched(f); f.onsubmit = e => { e.preventDefault(); busy(f.querySelector('.main'), '承認中…', async () => { const r = await api('admin.decide', { id: q.id, approve: true, no: pk.value, terms: readSched(f), note: f.note.value }); await done(r, `${r.no}番で承認しました。`); }); }; });
  /* 移動・入れ替え: 動かす棚 → 移す先 の順に押す */
  let mv = null; const bar = $('#mv'), mark = () => el.querySelectorAll('.rooms [data-no]').forEach(c => { c.classList.toggle('sel', !!mv && (+c.dataset.no === mv.a || +c.dataset.no === mv.b)); });
  const show = () => {
    $('#mvb').textContent = mv ? '移動をやめる' : '棚を移動・入れ替え'; el.querySelector('.rooms').classList.toggle('moving', !!mv); bar.hidden = !mv; mark(); if (!mv) return; const A = by.get(mv.a), B = by.get(mv.b);
    bar.className = 'msg mvbar'; bar.innerHTML = !mv.a ? '<b>1. 動かす棚</b>を押してください。' : !mv.b ? `<b>${mv.a}番 ${esc(A.name)}</b> を動かします。<b>2. 移す先</b>を押してください。使用中の棚を選ぶと、入れ替えになります。` :
      `<b>${mv.a}番 ${esc(A.name)}</b> ${B ? '⇄' : '→'} <b>${mv.b}番 ${B ? esc(B.name) : '（空き）'}</b><label class="ckl"><input type="checkbox" id="mvn" checked>会員にメールで知らせる</label><div class="row" style="margin-top:8px"><button class="btn main sm" id="mvgo">${B ? '入れ替える' : '移動する'}</button><button class="btn sm" id="mvre">選び直す</button></div>`;
    const go = $('#mvgo'); if (go) { go.onclick = () => busy2(go, async () => { await api('admin.shelfSet', { no: mv.a, newNo: mv.b, swap: !!B, notify: $('#mvn').checked }); await load(); await rentals(B ? `${mv.a}番と${mv.b}番を入れ替えました。` : `${mv.a}番から${mv.b}番へ移しました。`); }); $('#mvre').onclick = () => { mv = {}; show(); }; }
  };
  const busy2 = (b, f) => busy(b, '処理中…', f);
  $('#mvb').onclick = () => { mv = mv ? null : {}; show(); if (mv) bar.scrollIntoView({ block: 'nearest' }); };
  const step2 = n => { if (!mv.a) { if (!by.has(n)) return toast('使用中の棚を選んでください。'); mv.a = n; } else if (n === mv.a) mv = {}; else mv.b = n; show(); };
  const mem = c => d.members.find(x => x.code === c);

  /* 会員をえらぶ欄 */
  const people = (box, onPick) => {
    const l = d.members.filter(x => !x.no).sort((p, q) => p.nickname.localeCompare(q.nickname, 'ja')), wait = new Set(d.requests.map(q => q.code));
    box.innerHTML = l.length ? `${l.length > 6 ? '<input id="mq" type="search" placeholder="ニックネームか会員番号でさがす" aria-label="会員をさがす" autocomplete="off" style="margin-bottom:8px">' : ''}<div class="ppl">${l.map(x => `<label class="ck" data-k="${esc(fold(x.nickname + x.code))}"><input type="radio" name="code" value="${esc(x.code)}" required><span><b>${esc(x.nickname)}${wait.has(x.code) ? ' <span class="tag sel">申請中</span>' : ''}</b><small>${esc(x.code)}　本 ${x.books}冊</small></span></label>`).join('')}</div><p class="note">棚をまだ持っていない会員だけが出ます。</p>` : '<p class="msg">割り付けできる会員がいません。全員が棚を使っているか、会員がまだいません。</p>';
    const q = $('#mq'); if (q) q.oninput = () => box.querySelectorAll('[data-k]').forEach(c => { c.hidden = !c.dataset.k.includes(fold(q.value)); }); box.onchange = e => { if (e.target.name === 'code') onPick(mem(e.target.value)); }; return l.length;
  };
  /* 割り付け。x があれば、使う会員の変更 */
  const assign = (n, x) => {
    const e2 = open(x ? `${n}番　使う会員を変える` : `${n}番に割り付ける`, `<div class="msg">${x ? `いまは ${esc(x.owner)} さんの「${esc(x.name)}」です。変えると、${esc(x.owner)} さんの利用は終わります（本の登録は残ります）。` : `${spot(n)}。申請がなくても、すぐに使えるようになります。`}</div><form><h3>使う会員</h3><div id="pp"></div><h3>棚について</h3>${look({ name: '', ...(x ? { color: x.color } : {}) })}${schedForm(x || {})}<label class="ck"><input type="checkbox" name="notify" checked><span><b>会員にメールで知らせる</b></span></label><div class="row"><button class="btn main">${x ? 'この会員に変える' : '割り付ける'}</button><button type="button" class="btn" data-act="rentals">戻る</button></div></form>`), f = e2.querySelector('form'); let auto = '';
    const any = people($('#pp'), m => { const q = d.requests.find(k => k.code === m.code), nm = q ? q.name : [...m.nickname].slice(0, 12).join('') + 'の本棚'; if (!f.name.value || f.name.value === auto) f.name.value = auto = nm; if (q && !f.intro.value) f.intro.value = q.intro; }); f.querySelector('.main').disabled = !any; bindSched(f);
    f.onsubmit = e => { e.preventDefault(); busy(f.querySelector('.main'), '処理中…', async () => { const r = await api('admin.assign', { no: n, code: f.code.value, replace: !!x, ...readLook(f), terms: readSched(f), notify: f.notify.checked }), who = mem(f.code.value).nickname; await load(); await rentals(`${n}番を ${who} さんに割り付けました。${f.notify.checked ? r.mailed ? 'メールでお知らせしました。' : 'メールは送れませんでした。直接お知らせください。' : ''}`); }); };
  };
  on('[data-no]', b => {
    const n = +b.dataset.no, x = by.get(n); if (mv && b.closest('.rooms')) return step2(n);
    if (!x) { const q = wish.get(n); if (q) { toast('この場所には申請が届いています。'); return el.querySelector(`[data-ok="${CSS.escape(q.id)}"]`).closest('.manage').scrollIntoView({ block: 'center' }); } return assign(n); }
    const e2 = open(`${n}番　${x.name}`, `<div class="msg"></div><p><span class="tag t-${x.state}">${STATE[x.state]}</span>　${esc(x.owner)} さん（${esc(x.code)}）　本 ${x.books}冊</p><p class="note">${spot(n)}　利用開始 ${esc(x.since.slice(0, 10))}</p><div class="row"><button class="btn sm" id="as">使う会員を変える</button><button class="btn sm" id="ps">${x.paused ? '表示を再開する' : '一時停止する'}</button><button class="btn sm" id="fr">棚を空ける</button><button class="btn sm" data-act="rentals">戻る</button></div><form style="margin-top:20px"><h3>場所</h3><p class="note" style="margin:0 0 8px">使用中の番号を選ぶと、その棚と入れ替わります。</p><div id="pkb"></div><h3>棚について</h3>${look(x)}${schedForm(x)}<label class="ck" id="nt"><input type="checkbox" name="notify" checked><span><b>場所を変えたら、会員にメールで知らせる</b></span></label><button class="btn main" style="width:100%">変更を保存</button></form>`), f = e2.querySelector('form'), pk = picker($('#pkb'), { used, own: n, value: n, any: false, max: d.max, swap: true }); bindSched(f);
    f.onsubmit = e => { e.preventDefault(); const o = by.get(pk.value), sw = o && pk.value !== n; busy(f.querySelector('.main'), '保存中…', async () => { const r = await api('admin.shelfSet', { no: n, newNo: pk.value, swap: !!sw, notify: f.notify.checked, ...readLook(f), terms: readSched(f) }); await load(); await rentals(sw ? `${n}番と${r.no}番を入れ替えて、設定を保存しました。` : r.no !== n ? `${n}番から${r.no}番へ移して、設定を保存しました。` : `${r.no}番の設定を保存しました。`); }); };
    $('#as').onclick = () => assign(n, x);
    $('#ps').onclick = e => busy(e.currentTarget, '処理中…', async () => { await api('admin.shelfSet', { no: n, paused: !x.paused }); await load(); await rentals(x.paused ? `${n}番の表示を再開しました。` : `${n}番を一時停止しました。本人以外には見えません。`); });
    $('#fr').onclick = e => { const t = e.currentTarget; if (!t.dataset.ok) { t.dataset.ok = 1; t.textContent = '本当に空ける（本の登録は残ります）'; t.classList.add('main'); return; } busy(t, '処理中…', async () => { await api('admin.releaseShelf', { no: n }); await load(); await rentals(`${n}番を空けました。`); }); };
  });
}
$('#view').onclick = e => { const b = e.target.closest('[data-v]'); if (!b || b.dataset.v === S.view) return; if (b.dataset.v === 'member' && online() && !S.ready) return toast('みんなの棚は、GASを v1.4.0 に更新すると使えます。'); setView(b.dataset.v); if (S.view === 'member') toast('棚1台が会員1人分です。看板を押すと近づきます。'); };
$('#pPrev').onclick = () => step(-1); $('#pNext').onclick = () => step(1); $('#pName').onclick = () => { const n = bayNo(); n ? shelfInfo(n) : roomList(S.page); }; $('#pList').onclick = () => roomList(S.page);

const fold = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[\u30a1-\u30f6]/g, c => String.fromCharCode(c.charCodeAt(0) - 96)).replace(/[\s・、。「」]/g, '');
const row = b => { const d = dress(b); return `<button class="li" data-open="${esc(b.id)}"><span class="sp" style="background:${esc(d.color)}"></span><div><b>${esc(b.title)}</b><small>${esc([b.author, b.eventDate && dateText(b.eventDate), shelfName(b.shelf), !b.sample && b.ownerName && b.ownerName + ' さん'].filter(Boolean).join(' ／ '))}</small></div></button>`; };
const dateText = d => { const t = new Date(d + 'T00:00'); return isNaN(t) ? d : `${t.getFullYear()}年${t.getMonth() + 1}月${t.getDate()}日（${'日月火水木金土'[t.getDay()]}）`; };

/* ---------- 詳細 ---------- */
function setUrl(u) { try { history.replaceState(null, '', u); } catch (_) { /* 埋め込み表示ではURLを変えない */ } }
async function showBook(b, mesh) {
  if (S.cur) await closeBook(); S.cur = b; document.body.classList.add('reading'); $('#back').hidden = false; $('#tip').hidden = true;
  const ev = b.type === 'event', d = $('#detail'), on = S.marks.has(b.id), q = encodeURIComponent([b.title, b.author].filter(Boolean).join(' '));
  const buy = b.link || (ev ? '' : `https://www.amazon.co.jp/s?k=${q}&i=stripbooks${C.AMAZON_TAG ? '&tag=' + encodeURIComponent(C.AMAZON_TAG) : ''}`), amz = !b.link, ad = amz && C.AMAZON_TAG;
  d.innerHTML = `<div class="d-scroll"><h2>${esc(b.title)}</h2><div class="by">${b.author ? `<span>${esc(b.author)}</span>` : ''}${b.publisher ? `<span>${esc(b.publisher)}</span>` : ''}</div>
  ${ev ? `<dl class="facts">${[['日にち', b.eventDate && dateText(b.eventDate)], ['時間', b.eventTime], ['場所', b.place]].filter(x => x[1]).map(x => `<dt>${x[0]}</dt><dd>${esc(x[1])}</dd>`).join('')}</dl>` : ''}
  <p class="sum">${esc(b.summary)}</p>${b.comment ? `<div class="word"><b>${b.sample ? '書林のひとこと' : 'ひとこと'}</b>${esc(b.comment)}</div>` : ''}
  <div class="row"><button class="btn sm" id="read">${ico('play')}読み上げる</button><button class="btn sm" id="share">${ico('share')}共有する</button>${b.mine ? `<button class="btn sm" id="mng">公開範囲・編集</button>` : ''}${b.sample && S.me ? '<button class="btn sm" id="put">わたしの棚に置く</button>' : ''}</div>
  ${!b.sample && b.ownerName ? `<p class="note">登録：${esc(b.ownerName)} さん</p>${b.shelfNo && !ev ? `<div class="row" style="margin-top:6px"><button class="btn sm" data-shelf="${b.shelfNo}">この人の棚を見る</button></div>` : ''}` : ''}</div>
  <div class="d-foot"><div class="row"><button class="btn ${on ? 'on' : ''}" id="mark">${ico('mark')}<span>${on ? 'しおりを外す' : 'しおりをはさむ'}</span></button>${buy ? `<a class="btn main" target="_blank" rel="noopener noreferrer${ad ? ' sponsored' : ''}" href="${esc(buy)}">${ad ? '<span class="ad">広告</span>' : ''}${amz ? 'Amazonで見る' : 'リンクを開く'}</a>` : ''}</div>
  <p class="note">${ad ? 'Amazonのアソシエイトとして、書林は適格販売により収入を得ています。' : ''}${buy ? '外部サイトへ移動します。価格や在庫は移動先でご確認ください。' : ''}${b.sample ? '紹介文は書林が書いたものです。表紙はイメージです。' : ''}</p></div>`;
  d.hidden = false;
  $('#mark').onclick = () => toggleMark(b); $('#share').onclick = () => share(b); $('#read').onclick = () => narrate(b); if (b.mine) $('#mng').onclick = () => manage(b.id);
  const put = $('#put'); if (put) put.onclick = () => editor({ type: 'book', shelf: b.shelf, title: b.title, author: b.author, summary: b.summary, color: b.color });
  setUrl('?item=' + encodeURIComponent(b.id));
  if (S.shop) await S.shop.open(b, mesh);
}
async function closeBook() {
  if (!S.cur) return; S.cur = null; V.stopAudio(); $('#detail').hidden = true; $('#back').hidden = true; document.body.classList.remove('reading'); setUrl(location.pathname);
  if (S.shop) await S.shop.close();
}
$('#back').onclick = closeBook; addEventListener('keydown', e => { if (e.key === 'Escape' && !dlg.open) closeBook(); });

async function toggleMark(b) {
  const on = !S.marks.has(b.id); on ? S.marks.add(b.id) : S.marks.delete(b.id); store.set('marks', [...S.marks]);
  const m = $('#mark'); if (m && S.cur === b) { m.classList.toggle('on', on); m.querySelector('span').textContent = on ? 'しおりを外す' : 'しおりをはさむ'; }
  toast(on ? 'しおりをはさみました' : 'しおりを外しました'); if (S.me) api('marks.set', { id: b.id, on }).catch(e => toast('しおりをサーバーに保存できませんでした。' + e.message));
}

const talk = b => V.cleanNarration([b.title, b.author, b.type === 'event' ? [b.eventDate && dateText(b.eventDate), b.eventTime, b.place].filter(Boolean).join('、') : '', b.summary, b.comment].filter(Boolean).map(s => /[。！？!?]$/.test(s) ? s : s + '。').join('\n'));
let reading = false;
async function narrate(b) {
  if (reading) return V.stopAudio();
  const id = V.begin(), btn = $('#read'), text = talk(b); reading = true; // 押した直後に音の準備をする
  const label = (i, t) => { if (btn.isConnected) btn.innerHTML = ico(i) + t; }, end = () => { reading = false; label('play', '読み上げる'); };
  const device = () => { if (V.playDevice(id, text, end)) label('stop', '止める'); else { end(); toast('この端末では読み上げを使えません。'); } };
  if (!S.me) return device();
  label('stop', '声を準備中…（止める）');
  let on = true; const stopWatch = setInterval(() => { if (!btn.isConnected && on) { V.stopAudio(); reading = false; clearInterval(stopWatch); } }, 500);
  try { const a = await api('ai.tts', { text }); if (!btn.isConnected) return; await V.playData(id, a, end); if (reading) label('stop', '止める'); }
  catch (e) { if (btn.isConnected && reading) { toast('Geminiの音声を使えないため、端末の声で読み上げます。'); device(); } } finally { on = false; clearInterval(stopWatch); }
}

const base = () => location.origin + location.pathname;
function share(b) {
  const text = b ? (b.type === 'event' ? `【${b.title}】${[b.eventDate && dateText(b.eventDate), b.place].filter(Boolean).join(' ')}` : `『${b.title}』${b.author || ''}　書林で見つけた本です`) : '書林　歩いて本を選べるバーチャル書店です';
  const warn = b && !b.sample ? { private: 'いまは非公開です。このまま送っても、相手には見えません。先に「公開範囲・編集」で見せる相手を選んでください。', selected: '指定した会員だけに見えます。相手にはログインが必要です。', members: '会員だけに見えます。相手には会員登録が必要です。' }[b.visibility] : '';
  shareSheet({ title: b ? b.title : '書林', text, url: base() + (b ? '?item=' + encodeURIComponent(b.id) : ''), warn, bad: b && b.visibility === 'private' });
}
function shareSheet({ title, text, url, warn, bad }) {
  const e = encodeURIComponent;
  const el = open('共有する', `${warn ? `<div class="msg ${bad ? 'err' : ''}">${warn}</div>` : ''}<p style="margin-bottom:14px">${esc(text)}</p>
  <div class="list"><a class="btn line" target="_blank" rel="noopener" href="https://line.me/R/msg/text/?${e(text + '\n' + url)}">LINEで送る</a><button class="btn" id="cp">リンクをコピー</button>${navigator.share ? '<button class="btn" id="ns">ほかのアプリで送る</button>' : ''}
  <a class="btn" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text=${e(text)}&url=${e(url)}">Xに投稿</a><a class="btn" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${e(url)}">Facebookに投稿</a></div><label class="f" style="margin-top:16px"><span>リンク</span><input id="su" readonly value="${esc(url)}"></label>`);
  el.querySelector('#cp').onclick = async () => { try { await navigator.clipboard.writeText(url); toast('リンクをコピーしました'); } catch (_) { $('#su').select(); toast('下のリンクを長押ししてコピーしてください'); } };
  const n = el.querySelector('#ns'); if (n) n.onclick = () => navigator.share({ title, text, url }).catch(() => {});
}

/* ---------- 売り場・検索・しおり ---------- */
function shelves() {
  const cnt = id => S.books.filter(b => b.shelf === id).length;
  open('売り場', `<div class="grid">${[['entrance', '入口'], ['feature', '特集台'], ...SHELVES.map(s => [s.id, s.name]), ['window', '窓辺']].map(([i, n]) => `<button class="btn" data-go="${i}">${n.replace(/・/g, '・<wbr>').replace('（', '<wbr>（')}</button>`).join('')}</div>
  ${(() => { const l = [...S.shelves.values()].filter(x => x.open).sort((p, q) => p.no - q.no); return `<h3>みんなの棚（${l.length}）</h3><button class="btn" data-act="roomList" style="width:100%;margin-bottom:12px">第1室〜第${pages()}室の見取り図と一覧</button>${l.length > 8 ? '<label class="f"><span>棚の名前・持ち主でさがす</span><input id="shq" type="search" autocomplete="off"></label>' : ''}<div class="list" id="shl">${l.map(x => `<button class="li" data-shelf="${x.no}" data-k="${esc(fold(x.name + x.owner + x.intro))}"><span class="sp" style="background:${esc(x.color)}"></span><div><b>${esc(x.name)}</b><small>${x.no}番 ／ ${esc(x.owner)} さん ／ ${onShelf(x.no).length}冊</small></div></button>`).join('') || '<p>まだ公開されている棚がありません。</p>'}</div><h3>ジャンルの一覧</h3>`; })()}
  ${SHELVES.map(s => { const l = S.books.filter(b => b.shelf === s.id); return l.length ? `<details><summary>${s.name}の一覧（${cnt(s.id)}）</summary><div class="list">${l.map(row).join('')}</div></details>` : ''; }).join('')}`);
  const q = $('#shq'); if (q) q.oninput = () => { const w = fold(q.value); document.querySelectorAll('#shl .li').forEach(x => { x.hidden = !x.dataset.k.includes(w); }); };
}
function search() {
  const el = open('本をさがす', `<label class="f"><span>書名・著者・ことば</span>${mic('<input id="sq" type="search" placeholder="例：宮沢賢治、旅、猫" autocomplete="off">', 'sq')}</label><div class="list" id="sr"></div>`), q = $('#sq');
  const run = () => { const w = q.value.normalize('NFKC').split(/\s+/).map(fold).filter(Boolean), l = w.length ? S.books.filter(b => { const t = fold([b.title, b.author, b.publisher, b.summary, b.comment, b.place, shelfName(b.shelf), b.ownerName].join('|')); return w.every(x => t.includes(x)); }) : []; $('#sr').innerHTML = l.length ? l.map(row).join('') : w.length ? '<p>見つかりませんでした。ことばを短くするか、「店員に相談」もお試しください。</p>' : ''; };
  q.oninput = run; q.focus();
}
function marks() { const l = S.books.filter(b => S.marks.has(b.id)); open('しおり', l.length ? `<div class="list">${l.map(row).join('')}</div>` : '<p>しおりをはさんだ本が、ここに並びます。本を開いて「しおりをはさむ」を押してください。</p>'); }

/* ---------- メニュー・会員 ---------- */
function menu() {
  const b = (a, t, s) => `<button class="li" data-act="${a}"><div><b>${t}</b><small>${s}</small></div></button>`;
  open('メニュー', `${online() ? '' : '<div class="msg">見本モードです。会員登録・AI・写真登録は、config.js にGASのURLを設定すると使えます。</div>'}${S.me ? `<p style="margin-bottom:12px">${esc(S.me.nickname)} さん　<span class="tag">会員番号 ${esc(S.me.memberCode)}</span></p>` : ''}<div class="list">
  ${b('guide', '使い方ガイド', '歩き方、検索、音声入力、公開設定など')}${S.me ? b('myShelf', 'わたしの貸し棚', myShelf() ? `${myShelf().no}番　${esc(myShelf().name)}${myShelf().closed ? '（' + STATE[myShelf().state] + '）' : ''}` : S.req ? S.req.status === 'pending' ? '申請中（承認待ち）' : '申請は見送られました' : '管理者に申請して、自分の棚を借りる') + b('add', '本・イベントを登録', '写真から自動で読み取れます') + b('mine', '公開管理', '見せる相手と、公開・非公開の切り替え') : ''}${b('ai', 'AIの設定', 'モードと思考レベル')}${b('shareShop', 'お店を共有', 'LINEなどで書林のリンクを送る')}
  ${S.me ? b('password', 'パスワード変更', '') + (S.me.isAdmin ? b('rentals', '貸し棚の管理' + (S.pending ? ` <span class="new">申請 ${S.pending}件</span>` : ''), '申請の承認、場所と表示時間、使用状況') + b('admin', '管理者メニュー', '会員と公開中の登録') : '') + b('logout', 'ログアウト', '') : b('login', 'ログイン・会員登録', '')}</div><p class="ver">書林 ${esc(C.APP_VERSION)}</p>`);
}
const CONS = [['notice', '注意書き', '登録した内容は、選んだ範囲の人に表示されます。他人の個人情報や、権利を侵害する画像・文章は登録しません。データは運営者のGoogleスプレッドシートとDriveに保存され、AI機能で送った文章や写真はGoogleのGeminiで処理されます。'], ['disclaimer', '免責事項', '掲載内容やAIの回答の正確さは保証されません。サービスの停止やデータの消失が起きることがあります。'], ['ownRisk', '自己責任での利用', '利用者自身の判断と責任で利用します。イベントへの参加や購入も、内容を自分で確かめて行います。'], ['dispute', '当事者間での問題解決', '利用者どうしの問題は、当事者間で話し合って解決します。']];
const consent = () => `<h3>利用条件への同意</h3>${CONS.map(c => `<label class="ck"><input type="checkbox" name="${c[0]}" data-c><span><b>${c[1]}</b><small>${c[2]}</small></span></label>`).join('')}`;
const readC = f => Object.fromEntries(CONS.map(c => [c[0], f[c[0]] ? f[c[0]].checked : false]));
function gate(f) { const b = f.querySelector('.main'), u = () => { b.disabled = ![...f.querySelectorAll('[data-c]')].every(x => x.checked); }; f.addEventListener('change', u); u(); }

function login(tab = 'in', msg = '', mail = '') {
  const T = [['in', 'ログイン'], ['new', '新規登録'], ['lost', 'パスワードを忘れた']], em = `<label class="f"><span>メールアドレス</span><input name="email" type="email" autocomplete="username" required value="${esc(mail)}"></label>`;
  const el = open('会員', `<div class="tabs" role="tablist">${T.map(t => `<button role="tab" aria-selected="${t[0] === tab}" data-t="${t[0]}">${t[1]}</button>`).join('')}</div><div class="msg">${online() ? esc(msg) : '見本モードのため、まだログインできません。config.js にGASのURLを設定してください。'}</div><form>
  ${tab === 'in' ? em + pw('password', 'パスワード', 'current-password') + '<div id="cbox"></div><button class="btn main">ログイン</button>' : tab === 'new' ? `<label class="f"><span>ニックネーム</span><input name="nickname" maxlength="20" required autocomplete="nickname"></label>${em}${consent()}<button class="btn main" style="margin-top:10px">同意して登録する</button><p class="note">仮パスワードをメールでお送りします。</p>` : `<p style="margin-bottom:14px">登録したメールアドレスに、新しい仮パスワードをお送りします。</p>${em}<button class="btn main">仮パスワードを送る</button>`}</form><p class="ver">書林 ${esc(C.APP_VERSION)}</p>`);
  el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => login(b.dataset.t, '', (el.querySelector('[name=email]') || {}).value)); const f = el.querySelector('form'); if (tab === 'new') gate(f);
  f.onsubmit = e => { e.preventDefault(); const v = n => f[n].value.trim(); busy(f.querySelector('.main'), '送信中…', async () => {
    if (tab === 'new') { await api('auth.register', { email: v('email'), nickname: v('nickname'), consents: readC(f) }); return login('in', 'メールをお送りしました。届いた仮パスワードでログインしてください。見当たらないときは迷惑メールもご確認ください。', v('email')); }
    if (tab === 'lost') { await api('auth.reset', { email: v('email') }); return login('in', '登録がある場合、仮パスワードをお送りしました。24時間以内にログインしてください。', v('email')); }
    try { const r = await api('auth.login', { email: v('email'), password: f.password.value.trim(), consents: readC(f) }); setToken(r.token); S.me = r; if (r.mustChange) return password(); await signedIn(); dlg.close(); toast(r.nickname + ' さん、いらっしゃいませ'); }
    catch (x) { if (x.code === 'NEED_CONSENT' && !f.notice) { $('#cbox').innerHTML = consent(); setTimeout(() => gate(f)); } throw x; }
  }); };
}
async function signedIn() {
  const l = [...S.marks]; if (l.length) await api('marks.set', { ids: l, on: true }).catch(() => {});
  try { S.marks = new Set((await api('marks.list')).ids); store.set('marks', [...S.marks]); } catch (_) { /* 端末のしおりをそのまま使う */ }
  await load(); afterLink();
}
function password() {
  const must = S.me.mustChange, el = open(must ? '新しいパスワードを決める' : 'パスワード変更', `<div class="msg">${must ? '仮パスワードでログインしました。続けるには、ご自分のパスワードを設定してください。' : ''}</div><form>${must ? '' : pw('cur', '現在のパスワード', 'current-password')}${pw('n1', '新しいパスワード（英字と数字を含む8文字以上）', 'new-password')}${pw('n2', '新しいパスワード（確認）', 'new-password')}<div class="row"><button class="btn main">変更する</button>${must ? '<button type="button" class="btn" id="later">あとで変える（ログアウト）</button>' : ''}</div></form>`), f = el.querySelector('form');
  if (must) $('#later').onclick = async () => { await signOut(true); toast('ログアウトしました。次も同じ仮パスワードでログインできます（発行から24時間以内）。'); };
  f.onsubmit = e => { e.preventDefault(); if (f.n1.value !== f.n2.value) return say('新しいパスワードが2つの欄で違っています。', true); busy(f.querySelector('.main'), '変更中…', async () => { const r = await api('auth.change', { currentPassword: f.cur ? f.cur.value : '', newPassword: f.n1.value }); setToken(r.token); S.me = r; await signedIn(); dlg.close(); toast('パスワードを変更しました'); }); };
}
async function signOut(quiet) { const p = hasToken() ? api('auth.logout').catch(() => {}) : null; setToken(''); S.me = null; S.chat = []; S.marks = new Set(); store.set('marks', []); if (dlg.open) dlg.close(); await p; await closeBook(); await load(); if (!quiet) toast('ログアウトしました'); }
whenLost(() => { if (!S.me) return; S.me = null; toast('ログインの期限が切れました。もう一度ログインしてください。'); load(); });

/* ---------- 登録 ---------- */
function shrink(file, max = 1400) {
  return new Promise((ok, ng) => { const u = URL.createObjectURL(file), i = new Image(); i.onload = () => { const s = Math.min(1, max / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = i.width * s; c.height = i.height * s; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', .85)); }; i.onerror = () => { URL.revokeObjectURL(u); ng(new Error('この画像は開けません。JPEGかPNGでお試しください。')); }; i.src = u; });
}
function editor(b = {}, type) {
  if (!S.me) return login('in', '登録するにはログインしてください。');
  const t = type || b.type || 'book', el = open(b.id ? '登録内容を直す' : '本・イベントを登録', `<div class="msg"></div>
  <label class="btn" style="position:relative;width:100%">${ico('cam')}写真を撮る・選ぶ<input type="file" id="ph" accept="image/*" style="position:absolute;inset:0;opacity:0;min-height:0"></label><p class="note" style="margin-bottom:14px">表紙やチラシの写真から、AIが下の欄に書き込みます。内容を確かめてから登録してください。</p><div id="pv"></div>
  <form><label class="f"><span>種類</span><select name="type"><option value="book">本</option><option value="event" ${t === 'event' ? 'selected' : ''}>イベント</option></select></label>
  <label class="f"><span>タイトル<em>必須</em></span><input name="title" maxlength="100" required value="${esc(b.title)}"></label>
  <div class="two"><label class="f"><span data-l="author"></span><input name="author" maxlength="80" value="${esc(b.author)}"></label><label class="f bk"><span>出版社・レーベル</span><input name="publisher" maxlength="80" value="${esc(b.publisher)}"></label></div>
  <label class="f bk"><span>ジャンル（棚）</span><select name="shelf">${SHELVES.filter(s => s.id !== 'event').map(s => `<option value="${s.id}" ${b.shelf === s.id ? 'selected' : ''}>${s.name}</option>`).join('')}</select></label>
  <div class="two ev"><label class="f"><span>日にち</span><input type="date" name="eventDate" value="${esc(b.eventDate)}"></label><label class="f"><span>時間</span><input name="eventTime" maxlength="40" placeholder="例：13:00〜15:00" value="${esc(b.eventTime)}"></label></div><label class="f ev"><span>場所</span><input name="place" maxlength="120" value="${esc(b.place)}"></label>
  <label class="f"><span data-l="summary"></span>${mic(`<textarea name="summary" id="fs" maxlength="1200">${esc(b.summary)}</textarea>`, 'fs')}</label><label class="f"><span>ひとこと</span>${mic(`<textarea name="comment" id="fc" maxlength="300" style="min-height:76px">${esc(b.comment)}</textarea>`, 'fc')}</label>
  <label class="ck bk"><input type="checkbox" name="face" ${b.id ? b.face ? 'checked' : '' : 'checked'}><span><b>表紙を正面に向けて置く</b><small>外すと背表紙で並びます。棚がいっぱいのときは自動で背表紙になります。</small></span></label>
  <label class="f"><span>リンク</span><input name="link" type="url" maxlength="600" placeholder="https://" value="${esc(b.link)}"></label><button class="btn main" style="width:100%">${b.id ? '保存する' : '登録する（まずは非公開）'}</button></form>`), f = el.querySelector('form'); let cover = '', remove = false;
  const kind = () => { const ev = f.type.value === 'event'; el.querySelectorAll('.ev').forEach(x => x.hidden = !ev); el.querySelectorAll('.bk').forEach(x => x.hidden = ev); el.querySelector('[data-l=author]').textContent = ev ? '主催' : '著者'; el.querySelector('[data-l=summary]').textContent = ev ? '概要' : 'あらすじ'; }; f.type.onchange = kind; kind();
  if (b.hasCover) getCover(b).then(i => { if (i && !cover && f.isConnected) { $('#pv').innerHTML = `<img class="pre" alt="登録中の画像" src="${i.src}"><label class="ck"><input type="checkbox" id="rm"><span>この画像を外す</span></label>`; $('#rm').onchange = e => { remove = e.target.checked; }; } }).catch(() => {});
  $('#ph').onchange = async e => {
    const file = e.target.files[0]; if (!file) return; e.target.value = '';
    try { cover = await shrink(file); } catch (x) { return say(x.message, true); }
    $('#pv').innerHTML = `<img class="pre" alt="選んだ写真" src="${cover}"><label class="ck"><input type="checkbox" id="uc" checked><span>この写真を表紙・チラシとして使う</span></label>`; say('写真を読み取っています。20秒ほどかかることがあります。');
    try {
      const r = await api('ai.readImage', { image: cover, mode: S.mode, level: S.level, model: modeOf().model }); if (!f.isConnected) return; f.type.value = r.fields.type; kind(); el.querySelectorAll('.unsure').forEach(x => x.classList.remove('unsure'));
      for (const [k, v] of Object.entries(r.fields)) if (v && f[k]) f[k].value = v; r.unsure.forEach(k => { if (f[k] && f[k].classList) f[k].classList.add('unsure'); });
      say(r.unsure.length ? '読み取りました。黄色の欄は自信がない部分です。必ずご確認ください。' : '読み取りました。間違いがないかご確認ください。');
    } catch (x) { if (f.isConnected) say(x.message + ' 手で入力して登録することもできます。', true); }
  };
  f.onsubmit = e => { e.preventDefault(); const i = Object.fromEntries(new FormData(f)); i.id = b.id; i.color = b.color; i.face = f.face.checked; const uc = $('#uc'); busy(f.querySelector('.main'), '保存中…', async () => { const r = await api('items.save', { item: i, cover: cover && uc && uc.checked ? cover : '', removeCover: remove }); await load(); if (b.id) { await closeBook(); toast('保存しました'); mine(); } else manage(r.id, '登録しました。いまは非公開です。見せる相手を選べます。' + (S.ready && !myShelf() && i.type === 'book' ? '貸し棚に並べるには、メニューの「わたしの貸し棚」から申請してください。' : '')); }); };
}

/* ---------- 公開管理 ---------- */
function mine() {
  const el = open('公開管理', `<div class="msg"></div>${S.mine.length ? S.mine.map(b => { const on = b.visibility !== 'private'; return `<div class="manage"><b>${esc(b.title)}</b><br><span class="tag ${on ? b.visibility === 'selected' ? 'sel' : 'pub' : ''}">${VIS[b.visibility]}${b.visibility === 'selected' ? ` ${b.sharedWith.length}人` : ''}</span><div class="row"><button class="sw" role="switch" aria-checked="${on}" data-sw="${esc(b.id)}"><i></i>${on ? '公開' : '非公開'}</button><button class="btn sm" data-m="${esc(b.id)}">見せる相手</button><button class="btn sm" data-e="${esc(b.id)}">編集</button><button class="btn sm" data-x="${esc(b.id)}">削除</button></div></div>`; }).join('') : '<p>まだ登録がありません。</p>'}<button class="btn main" data-act="add" style="margin-top:8px">本・イベントを登録</button>`), by = i => S.mine.find(b => b.id === i);
  el.querySelectorAll('[data-m]').forEach(x => x.onclick = () => manage(x.dataset.m)); el.querySelectorAll('[data-e]').forEach(x => x.onclick = () => editor(by(x.dataset.e)));
  el.querySelectorAll('[data-sw]').forEach(x => x.onclick = () => { const b = by(x.dataset.sw), last = store.get('vis.' + b.id, ''); if (b.visibility === 'private' && !last && !b.sharedWith.length) return manage(b.id, 'はじめて公開します。見せる相手を選んでください。'); const next = b.visibility !== 'private' ? 'private' : last === 'selected' && !b.sharedWith.length ? '' : last || 'selected'; if (!next) return manage(b.id); busy(x, '切り替え中…', async () => { if (next === 'private') store.set('vis.' + b.id, b.visibility); await api('items.visibility', { id: b.id, visibility: next }); await load(); mine(); toast(next === 'private' ? '非公開にしました' : `公開しました（${VIS[next]}）`); }); });
  el.querySelectorAll('[data-x]').forEach(x => x.onclick = () => { if (x.dataset.ok) return busy(x, '削除中…', async () => { await api('items.remove', { id: x.dataset.x }); store.set('vis.' + x.dataset.x); await closeBook(); await load(); mine(); toast('削除しました'); }); x.dataset.ok = 1; x.textContent = '本当に削除する'; x.classList.add('main'); });
}
async function manage(id, msg = '') {
  const b = S.mine.find(x => x.id === id); if (!b) return; let sel = new Map(b.sharedWith.map(p => [p.code, p])), ppl = new Map(sel);
  const el = open('見せる相手', `<div class="msg">${esc(msg)}</div><p style="margin-bottom:12px;font:700 18px var(--serif)">${esc(b.title)}</p><form>${Object.entries(VIS).map(([k, n]) => `<label class="ck"><input type="radio" name="v" value="${k}" ${b.visibility === k ? 'checked' : ''}><span><b>${n}</b><small>${{ private: 'ほかの人には見えません', selected: '下で選んだ家族や友人だけに見えます', members: 'ログインした会員全員に見えます', public: '会員登録していない人にも見えます' }[k]}</small></span></label>`).join('')}
  <div id="who"><h3>指定する会員</h3><div id="pl"></div><label class="f"><span>会員番号かメールアドレスで追加</span><input id="pk" autocomplete="off" placeholder="例：S-ABC234"></label><button type="button" class="btn sm" id="pa">追加</button><p class="note">会員番号は、相手の「メニュー」に表示されています。</p></div><button class="btn main" style="width:100%;margin-top:18px">この設定にする</button></form><div class="row"><button class="btn sm" id="ed">内容を編集</button><button class="btn sm" id="sh">${ico('share')}共有する</button></div>`), f = el.querySelector('form');
  const draw = () => { const p = $('#pl'); if (!p) return; p.innerHTML = [...ppl.values()].map(x => `<label class="ck"><input type="checkbox" value="${esc(x.code)}" ${sel.has(x.code) ? 'checked' : ''}><span>${esc(x.nickname)}<small>${esc(x.code)}</small></span></label>`).join('') || '<p class="note" style="margin-bottom:10px">まだ選ばれていません。</p>'; p.querySelectorAll('input').forEach(i => i.onchange = () => i.checked ? sel.set(i.value, ppl.get(i.value)) : sel.delete(i.value)); };
  const vis = () => { $('#who').hidden = f.v.value !== 'selected'; }; f.addEventListener('change', vis); vis(); draw();
  api('people.list').then(r => { r.people.forEach(p => ppl.has(p.code) || ppl.set(p.code, p)); if (f.isConnected) draw(); }).catch(() => {});
  $('#pa').onclick = e => busy(e.currentTarget, '確認中…', async () => { const k = $('#pk').value.trim(); if (!k) return; const { person: p } = await api('people.find', { key: k }); ppl.set(p.code, p); sel.set(p.code, p); $('#pk').value = ''; draw(); say(p.nickname + ' さんを追加しました。「この設定にする」を押すと反映されます。'); });
  $('#pk').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#pa').click(); } };
  $('#ed').onclick = () => editor(b); $('#sh').onclick = () => share(S.mine.find(x => x.id === id));
  f.onsubmit = e => { e.preventDefault(); busy(f.querySelector('.main'), '保存中…', async () => { const v = f.v.value; await api('items.visibility', { id, visibility: v, members: [...sel.keys()] }); if (v !== 'private') store.set('vis.' + id, v); await load(); mine(); toast('公開範囲を変更しました：' + VIS[v]); }); };
}

/* ---------- AI ---------- */
const modeOf = () => C.MODES.find(m => m.id === S.mode) || C.MODES.find(m => m.id === C.DEFAULT_MODE) || C.MODES[0];
if (!C.MODES.some(m => m.id === S.mode)) S.mode = modeOf().id;
const modes = () => `<h3>モード</h3>${C.MODES.map(m => `<label class="mode"><input type="radio" name="mode" value="${m.id}" ${m.id === S.mode ? 'checked' : ''}><span><b>${m.name}${m.isNew ? '<span class="new">New</span>' : ''}</b><small>${m.engine ? m.engine + '　' : ''}${m.desc}</small></span></label>`).join('')}<h3>思考レベル</h3><p class="note" style="margin:0 0 8px">自動モードのときは、内容に合わせて自動で決まります。</p>${C.LEVELS.map(l => `<label class="mode"><input type="radio" name="level" value="${l.id}" ${l.id === S.level ? 'checked' : ''}><span><b>${l.name}</b><small>${l.desc}</small></span></label>`).join('')}`;
function bindModes(el, done) { el.addEventListener('change', e => { if (e.target.name === 'mode') { S.mode = e.target.value; store.set('mode', S.mode); } else if (e.target.name === 'level') { S.level = e.target.value; store.set('level', S.level); } else return; done && done(); }); }
function aiSettings() { open('AIの設定', `<div id="ms">${modes()}</div><p class="note">「店員に相談」と、写真の読み取りに使います。混み合って使えないときは、自動で別のキーや軽いモデルに切り替わります。</p>`); bindModes($('#ms')); }
function clerk() {
  const lab = () => modeOf().name + (S.mode === 'auto' ? '' : `・思考レベル ${C.LEVELS.find(l => l.id === S.level).name}`);
  const el = open('店員に相談', `<div class="msg"></div><div class="chat" id="cl"></div><form><label class="f"><span>ご相談</span>${mic('<textarea id="cq" maxlength="3000" style="min-height:88px" placeholder="例：旅行の前に読みたい、短めの本はありますか"></textarea>', 'cq')}</label><button class="btn main" style="width:100%">相談する</button></form><details id="md"><summary>${lab()}</summary><div>${modes()}</div></details>`), f = el.querySelector('form');
  bindModes($('#md'), () => { $('#md summary').textContent = lab(); });
  const draw = () => { $('#cl').innerHTML = S.chat.map(m => `<div class="b ${m.role === 'me' ? 'me' : ''}">${esc(m.text)}${m.note ? `<small>${esc(m.note)}</small>` : ''}</div>${m.ids && m.ids.length ? `<div class="list">${m.ids.map(i => S.books.find(b => b.id === i)).filter(Boolean).map(row).join('')}</div>` : ''}`).join('') || '<div class="b">いらっしゃいませ。気分や読みたいことを教えてください。店内の本からお探しします。</div>'; }; draw();
  f.onsubmit = e => { e.preventDefault(); if (!S.me) return online() ? login('in', '店員への相談には、ログインが必要です。') : say('店員への相談は、GASを設定すると使えます。', true); V.stopListening(); const t = $('#cq').value.trim(); if (!t) return;
    busy(f.querySelector('.main'), '考えています…', async () => { const r = await api('ai.chat', { message: t, mode: S.mode, level: S.level, model: modeOf().model, history: S.chat.slice(-6).map(m => ({ role: m.role, text: m.text })), catalog: S.books.slice(0, 160).map(b => [b.id, b.title, b.author, shelfName(b.shelf)].join('|')).join('\n') }); S.chat.push({ role: 'me', text: t }, { role: 'ai', text: r.reply, ids: r.ids, note: (r.switched ? '選んだモデルが使えないため、別のモデルが答えました：' : 'モデル：') + r.model }); say(''); if (f.isConnected) { $('#cq').value = ''; draw(); $('#cl').lastElementChild.scrollIntoView({ block: 'nearest' }); } }); };
}

/* ---------- 管理者 ---------- */
async function admin() {
  open('管理者メニュー', '<p>読み込んでいます…</p>'); let u, it; try { [u, it] = await Promise.all([api('admin.users'), api('admin.items')]); } catch (e) { return void (body.innerHTML = `<div class="msg err">${esc(e.message)}</div>`); }
  const el = open('管理者メニュー', `<div class="msg"></div><h3>会員（${u.users.length}人）</h3>${u.users.map(x => `<div class="manage"><b>${esc(x.nickname)}</b> <span class="tag">${x.admin ? '管理者' : x.status === 'stopped' ? '停止中' : x.waiting ? '初回ログイン待ち' : '利用中'}</span><br><small>${esc(x.code)}${x.email ? '　' + esc(x.email) : ''}</small><div class="row"><button class="btn sm" data-tmp="${esc(x.code)}">仮パスワードを送る</button>${x.admin ? '' : `<button class="btn sm" data-st="${esc(x.code)}" data-to="${x.status === 'stopped' ? 'active' : 'stopped'}">${x.status === 'stopped' ? '利用を再開' : '利用を停止'}</button>`}${x.shelfNo ? `<button class="btn sm" data-rs="${esc(x.code)}">${x.shelfNo}番の棚を空ける</button>` : ''}</div></div>`).join('')}
  <details><summary>会員を追加する</summary><form><label class="f"><span>ニックネーム</span><input name="nickname" required maxlength="20"></label><label class="f"><span>メールアドレス</span><input name="email" type="email" required></label><button class="btn main">追加して仮パスワードを送る</button></form></details>
  <h3>公開中の登録（${it.items.length}件）</h3>${it.items.map(b => `<div class="manage"><b>${esc(b.title)}</b><br><small>${esc(b.ownerName)} さん　${VIS[b.visibility]}</small><div class="row"><button class="btn sm" data-un="${esc(b.id)}">非公開に戻す</button></div></div>`).join('') || '<p>ありません。</p>'}<p class="note">「非公開」と「指定した会員」の登録は、ここには表示されません。</p>`);
  const on = (s, f) => el.querySelectorAll(s).forEach(x => x.onclick = () => busy(x, '処理中…', () => f(x.dataset)));
  on('[data-tmp]', async d => { await api('admin.issueTemp', { code: d.tmp }); say('ご本人のメールに仮パスワードを送りました。'); }); on('[data-rs]', async d => { await api('admin.releaseShelf', { code: d.rs }); await load(); await admin(); }); on('[data-st]', async d => { await api('admin.status', { code: d.st, status: d.to }); await admin(); }); on('[data-un]', async d => { await api('admin.unpublish', { id: d.un }); await load(); await admin(); });
  const f = el.querySelector('form'); f.onsubmit = e => { e.preventDefault(); busy(f.querySelector('.main'), '送信中…', async () => { await api('admin.addUser', { nickname: f.nickname.value, email: f.email.value }); await admin(); say('追加して、仮パスワードを送りました。'); }); };
}

/* ---------- 使い方 ---------- */
function guide() {
  const g = [['店内を歩く', ['床の矢印を押すと、そこへ移動します。看板や「売り場」からも移動できます。', '画面をなぞると、まわりを見渡せます。2本の指かマウスのホイールで拡大できます。']], ['ジャンルの棚と、みんなの棚', ['左下のボタンで切り替えます。「ジャンル」は12の分野ごと、「みんなの棚」は会員ごとに本が並びます。', '「みんなの棚」では、棚1台が会員1人分です。棚は第1室から第9室まであり、下の「＜ ＞」で部屋を切り替えます。棚の前では、隣の棚へ移ります。', '「一覧」を押すと、部屋ごとの見取り図と棚の一覧が開きます。番号を押すと、その棚の前へ移動します。']], ['貸し棚を使う', ['会員は、管理者に申請して承認されると、1人1台の棚を使えます。「空いています」の棚を押すか、メニューの「わたしの貸し棚」から申請します。', '申請では、見取り図から場所を選び、期間・曜日・時間帯を決めます。平日だけ、土日・祝日だけも選べます。', '承認後も、棚の名前と曜日・時間帯はいつでも変えられます。場所と期間を変えるときは、もう一度申請します。', '時間外の棚は「ただいま時間外」と表示され、本は隠れます。', '見本の本は「わたしの棚に置く」で自分の棚にも置けます。非公開の本は、自分にしか見えません。']], ['本を手に取る', ['文字の入った背表紙や、表紙の見える本を押します。無地に近い本は棚の飾りです。', '手に取った本は、指でなぞると裏や背も見られます。左上の「＜」で棚に戻ります。']], ['検索と音声入力', ['虫眼鏡を押して、書名・著者・ことばでさがします。', 'マイクを押すと声で入力できます。話の途中で間が空いても聞き続け、もう一度押すと止まります。']], ['しおり', ['「しおりをはさむ」を押した本は、右上のしおりから開けます。ログインすると、別の端末でも使えます。']], ['読み上げ', ['本を開いて「読み上げる」を押します。会員はGeminiの声、それ以外の方は端末の声になります。']], ['店員に相談（AI）', ['ふだんは「日々の暮らしをサポート」と、思考レベル「低」で十分です。', 'じっくり比べたいときは、思考レベルの「高」を選びます。返事に時間がかかります。', '「自動モード」では、相談の内容に合わせて思考レベルが決まります。', 'AIの答えは間違うことがあります。大事なことはご自身で確かめてください。']], ['写真から登録', ['メニューの「本・イベントを登録」で、表紙やチラシを撮ると、タイトルや日時が自動で入ります。', '黄色の欄は読み取りに自信がない部分です。']], ['公開の設定', ['登録した直後は、必ず「非公開（自分だけ）」です。', '「公開管理」で、指定した会員・登録会員・全体から選べます。スイッチで公開と非公開を切り替えられます。', '家族や友人を指定するには、相手の会員番号かメールアドレスを入力します。']], ['共有', ['本を開いて「共有する」を押すと、LINEなどでリンクを送れます。リンクを送っても、公開範囲の外の人には見えません。']], ['パスワード', ['初回は、メールの仮パスワードでログインし、自分のパスワードに変えます。', '忘れたときは、ログイン画面の「パスワードを忘れた」から再発行できます。目のマークで文字を確認できます。']]];
  open('使い方ガイド', `<div class="guide">${g.map(([t, l]) => `<h3>${t}</h3><ul>${l.map(x => `<li>${x}</li>`).join('')}</ul>`).join('')}</div>`);
}
const ACT = { guide, add: () => editor(), addEvent: () => editor({}, 'event'), addBook: () => editor({}, 'book'), roomList: () => roomList(), shelfEdit, applyChange: () => apply(), rentals: () => rentals(), shelfInfo: (a, no) => shelfInfo(no), claim: (a, no) => claim(no), myShelf: () => { const m = myShelf(); if (!m) return S.req ? requestInfo() : claim(); dlg.close(); goShelf(m.no); shelfInfo(m.no); }, mine, ai: aiSettings, shareShop: () => share(null), password, admin, logout: () => signOut(), login: () => login() };
$('#bShelf').onclick = shelves; $('#bSearch').onclick = search; $('#bMark').onclick = marks; $('#bMenu').onclick = menu; $('#bClerk').onclick = clerk;
$('#logo').onclick = async () => { await closeBook(); if (S.shop) S.shop.goTo('entrance'); };

/* ---------- 開店 ---------- */
let wanted = new URLSearchParams(location.search).get('item'), wantShelf = +new URLSearchParams(location.search).get('shelf') || 0;
function afterLink() {
  if (wantShelf) { const x = S.shelves.get(wantShelf); if (x && x.open) { const n = wantShelf; wantShelf = 0; setTimeout(() => goShelf(n), 500); return true; } }
  if (!wanted) return; const b = S.books.find(x => x.id === wanted); if (b) { wanted = ''; setTimeout(() => showBook(b), 500); return true; } }
async function film(v) { // assets/xxx.mp4 または drive:ファイル名
  if (!v) return ''; if (!/^drive:/.test(v)) return v; const r = await api('asset.get', { id: v.slice(6) }); return URL.createObjectURL(new Blob([Uint8Array.from(atob(r.data), c => c.charCodeAt(0))], { type: r.mime }));
}
const video = src => Object.assign(document.createElement('video'), { src, muted: true, playsInline: true, autoplay: true });
function credit() { const c = $('#credit'); c.textContent = C.VIDEO_CREDIT; c.hidden = !C.VIDEO_CREDIT; }
async function entrance() {
  let src; try { src = await film(C.ENTRANCE_VIDEO); } catch (e) { return; } if (!src || wanted || wantShelf) return;
  const v = video(src), veil = $('#veil'), sk = $('#skip');
  await new Promise(ok => { v.onended = v.onerror = ok; sk.onclick = ok; const t = setTimeout(ok, 9000); v.onplaying = () => { clearTimeout(t); veil.classList.add('film'); sk.hidden = false; }; veil.prepend(v); v.play().catch(ok); }); sk.hidden = true;
}
(async () => {
  const wait = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);
  const chars = SAMPLE_BOOKS.map(b => b.title + b.author).join('') + SHELVES.map(s => s.name).join('') + '年の瀬に開きたい本書林';
  await wait(document.fonts.load('700 40px "Shippori Mincho"', chars).then(f => Promise.all([document.fonts.load('800 40px "Shippori Mincho"', chars), document.fonts.load('600 40px "Shippori Mincho"', chars)])).catch(() => {}), 4000);
  try {
    const { Store } = await import('./js/store3d.js?v=1.5.0');
    S.shop = new Store($('#shop'), $('#hero'), { getCover, onBook: showBook, onAct: (a, no) => ACT[a] && ACT[a](null, no), onShelf: shelfInfo, onMove: () => setTimeout(where), onHover(b, x, y) { const t = $('#tip'); t.hidden = !b; if (b) { t.textContent = b.title; t.style.left = Math.max(90, Math.min(innerWidth - 90, x)) + 'px'; t.style.top = Math.max(60, y) + 'px'; } } });
    S.books = C.SHOW_SAMPLE_BOOKS ? SAMPLE_BOOKS : []; stock();
  } catch (e) { console.error(e); $('#bar').style.background = '#efe2ca'; toast('この端末では3Dを表示できません。「売り場」の一覧から本を選べます。'); }
  const data = online() ? (async () => { if (hasToken()) try { S.me = await api('auth.me'); if (S.me.mustChange) { S.me = null; setToken(''); } } catch (e) { if (e.code !== 'NETWORK') S.me = null; } if (S.me) await signedIn(); else await load(); })() : null;
  await entrance(); if ((wanted || wantShelf) && data) await wait(data, 12000);
  $('#veil').classList.add('off'); setTimeout(() => $('#veil').remove(), 1000);
  if (C.WINDOW_VIDEO && S.shop) film(C.WINDOW_VIDEO).then(s => { const v = video(s); v.loop = true; v.oncanplay = () => { v.oncanplay = null; S.shop.setView(v); credit(); }; v.play().catch(() => addEventListener('pointerdown', () => v.play(), { once: true })); }).catch(e => console.warn('窓の映像を表示できません', e));
  if (data) await data.catch(() => {});
  setInterval(async () => { // 表示時間の切り替わりを、開いたままの画面にも反映する
    if (document.hidden || S.cur || dlg.open || !(S.pending || S.me || [...S.shelves.values()].some(x => x.timed))) return; const old = S.sig; try { const d = await api('items.list'); if (JSON.stringify(d) !== old && !S.cur && !dlg.open) await load(d); } catch (_) { /* 次の回に任せる */ }
  }, 300000);
  if ((wanted || wantShelf) && !afterLink() && (wanted || wantShelf)) { if (!S.me && online()) login('in', 'この共有リンクは、公開相手だけが見られます。心当たりのある方はログインしてください。'); else { toast('このリンクの本や棚は、見つからないか公開されていません。'); wanted = ''; wantShelf = 0; } }
  else if (!store.get('seen', false) && !S.cur) { store.set('seen', true); toast('床の矢印で移動、なぞって見回せます。気になる本を押してみてください。'); }
})();
