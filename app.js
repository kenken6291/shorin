import { SAMPLE_BOOKS, SHELVES } from './js/books.js';
import { api, online, hasToken, setToken, store, whenLost } from './js/api.js';
import * as V from './js/voice.js';
import { dress } from './js/draw.js';

const C = window.SHORIN_CONFIG, $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ico = n => `<svg aria-hidden="true"><use href="#i-${n}"/></svg>`;
const shelfName = id => (SHELVES.find(s => s.id === id) || {}).name || '';
const VIS = { private: '非公開（自分だけ）', selected: '指定した会員', members: '登録会員', public: '全体（だれでも）' };
const S = { me: null, mine: [], books: [], marks: new Set(store.get('marks', [])), chat: [], mode: store.get('mode', C.DEFAULT_MODE), level: store.get('level', C.DEFAULT_LEVEL), cur: null, shop: null };

/* ---------- 小さな道具 ---------- */
let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 4200); }
const dlg = $('#dlg'), body = $('#dBody');
function open(title, html) { V.stopListening(); $('#dTitle').textContent = title; body.innerHTML = html; $('#dClose').hidden = locked(); body.scrollTop = 0; if (!dlg.open) dlg.showModal(); return body; }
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
  const go = e.target.closest('[data-go]'); if (go) { dlg.close(); if (S.shop) S.shop.goTo(go.dataset.go); else shelves(); return; }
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
async function load() {
  let items = []; if (online()) try { items = (await api('items.list')).items; } catch (e) { toast(e.message); }
  S.mine = items.filter(x => x.mine); S.books = [...items, ...(C.SHOW_SAMPLE_BOOKS ? SAMPLE_BOOKS : [])];
  if (S.shop) S.shop.setBooks(S.books);
}
const fold = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[\u30a1-\u30f6]/g, c => String.fromCharCode(c.charCodeAt(0) - 96)).replace(/[\s・、。「」]/g, '');
const row = b => { const d = dress(b); return `<button class="li" data-open="${esc(b.id)}"><span class="sp" style="background:${esc(d.color)}"></span><div><b>${esc(b.title)}</b><small>${esc([b.author, b.eventDate && dateText(b.eventDate), shelfName(b.shelf)].filter(Boolean).join(' ／ '))}</small></div></button>`; };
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
  <div class="row"><button class="btn sm" id="read">${ico('play')}読み上げる</button><button class="btn sm" id="share">${ico('share')}共有する</button>${b.mine ? `<button class="btn sm" id="mng">公開範囲・編集</button>` : ''}</div>
  ${!b.sample && b.ownerName ? `<p class="note">登録：${esc(b.ownerName)} さん</p>` : ''}</div>
  <div class="d-foot"><div class="row"><button class="btn ${on ? 'on' : ''}" id="mark">${ico('mark')}<span>${on ? 'しおりを外す' : 'しおりをはさむ'}</span></button>${buy ? `<a class="btn main" target="_blank" rel="noopener noreferrer${ad ? ' sponsored' : ''}" href="${esc(buy)}">${ad ? '<span class="ad">広告</span>' : ''}${amz ? 'Amazonで見る' : 'リンクを開く'}</a>` : ''}</div>
  <p class="note">${ad ? 'Amazonのアソシエイトとして、書林は適格販売により収入を得ています。' : ''}${buy ? '外部サイトへ移動します。価格や在庫は移動先でご確認ください。' : ''}${b.sample ? '紹介文は書林が書いたものです。表紙はイメージです。' : ''}</p></div>`;
  d.hidden = false;
  $('#mark').onclick = () => toggleMark(b); $('#share').onclick = () => share(b); $('#read').onclick = () => narrate(b); if (b.mine) $('#mng').onclick = () => manage(b.id);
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

function share(b) {
  const url = location.origin + location.pathname + (b ? '?item=' + encodeURIComponent(b.id) : ''), text = b ? (b.type === 'event' ? `【${b.title}】${[b.eventDate && dateText(b.eventDate), b.place].filter(Boolean).join(' ')}` : `『${b.title}』${b.author || ''}　書林で見つけた本です`) : '書林　歩いて本を選べるバーチャル書店です', e = encodeURIComponent;
  const warn = b && !b.sample ? { private: 'いまは非公開です。このまま送っても、相手には見えません。先に「公開範囲・編集」で見せる相手を選んでください。', selected: '指定した会員だけに見えます。相手にはログインが必要です。', members: '会員だけに見えます。相手には会員登録が必要です。' }[b.visibility] : '';
  const el = open('共有する', `${warn ? `<div class="msg ${b.visibility === 'private' ? 'err' : ''}">${warn}</div>` : ''}<p style="margin-bottom:14px">${esc(text)}</p>
  <div class="list"><a class="btn line" target="_blank" rel="noopener" href="https://line.me/R/msg/text/?${e(text + '\n' + url)}">LINEで送る</a><button class="btn" id="cp">リンクをコピー</button>${navigator.share ? '<button class="btn" id="ns">ほかのアプリで送る</button>' : ''}
  <a class="btn" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text=${e(text)}&url=${e(url)}">Xに投稿</a><a class="btn" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${e(url)}">Facebookに投稿</a></div><label class="f" style="margin-top:16px"><span>リンク</span><input id="su" readonly value="${esc(url)}"></label>`);
  el.querySelector('#cp').onclick = async () => { try { await navigator.clipboard.writeText(url); toast('リンクをコピーしました'); } catch (_) { $('#su').select(); toast('下のリンクを長押ししてコピーしてください'); } };
  const n = el.querySelector('#ns'); if (n) n.onclick = () => navigator.share({ title: b ? b.title : '書林', text, url }).catch(() => {});
}

/* ---------- 売り場・検索・しおり ---------- */
function shelves() {
  const cnt = id => S.books.filter(b => b.shelf === id).length;
  open('売り場', `<div class="grid">${[['entrance', '入口'], ['feature', '特集台'], ...SHELVES.map(s => [s.id, s.name]), ['window', '窓辺']].map(([i, n]) => `<button class="btn" data-go="${i}">${n}</button>`).join('')}</div>
  ${SHELVES.map(s => { const l = S.books.filter(b => b.shelf === s.id); return l.length ? `<details><summary>${s.name}の一覧（${cnt(s.id)}）</summary><div class="list">${l.map(row).join('')}</div></details>` : ''; }).join('')}`);
}
function search() {
  const el = open('本をさがす', `<label class="f"><span>書名・著者・ことば</span>${mic('<input id="sq" type="search" placeholder="例：宮沢賢治、旅、猫" autocomplete="off">', 'sq')}</label><div class="list" id="sr"></div>`), q = $('#sq');
  const run = () => { const w = q.value.normalize('NFKC').split(/\s+/).map(fold).filter(Boolean), l = w.length ? S.books.filter(b => { const t = fold([b.title, b.author, b.publisher, b.summary, b.comment, b.place, shelfName(b.shelf)].join('|')); return w.every(x => t.includes(x)); }) : []; $('#sr').innerHTML = l.length ? l.map(row).join('') : w.length ? '<p>見つかりませんでした。ことばを短くするか、「店員に相談」もお試しください。</p>' : ''; };
  q.oninput = run; q.focus();
}
function marks() { const l = S.books.filter(b => S.marks.has(b.id)); open('しおり', l.length ? `<div class="list">${l.map(row).join('')}</div>` : '<p>しおりをはさんだ本が、ここに並びます。本を開いて「しおりをはさむ」を押してください。</p>'); }

/* ---------- メニュー・会員 ---------- */
function menu() {
  const b = (a, t, s) => `<button class="li" data-act="${a}"><div><b>${t}</b><small>${s}</small></div></button>`;
  open('メニュー', `${online() ? '' : '<div class="msg">見本モードです。会員登録・AI・写真登録は、config.js にGASのURLを設定すると使えます。</div>'}${S.me ? `<p style="margin-bottom:12px">${esc(S.me.nickname)} さん　<span class="tag">会員番号 ${esc(S.me.memberCode)}</span></p>` : ''}<div class="list">
  ${b('guide', '使い方ガイド', '歩き方、検索、音声入力、公開設定など')}${S.me ? b('add', '本・イベントを登録', '写真から自動で読み取れます') + b('mine', '公開管理', '見せる相手と、公開・非公開の切り替え') : ''}${b('ai', 'AIの設定', 'モードと思考レベル')}${b('shareShop', 'お店を共有', 'LINEなどで書林のリンクを送る')}
  ${S.me ? b('password', 'パスワード変更', '') + (S.me.isAdmin ? b('admin', '管理者メニュー', '会員と公開中の登録') : '') + b('logout', 'ログアウト', '') : b('login', 'ログイン・会員登録', '')}</div><p class="ver">書林 ${esc(C.APP_VERSION)}</p>`);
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
  <label class="f bk"><span>棚</span><select name="shelf">${SHELVES.filter(s => s.id !== 'event').map(s => `<option value="${s.id}" ${b.shelf === s.id ? 'selected' : ''}>${s.name}</option>`).join('')}</select></label>
  <div class="two ev"><label class="f"><span>日にち</span><input type="date" name="eventDate" value="${esc(b.eventDate)}"></label><label class="f"><span>時間</span><input name="eventTime" maxlength="40" placeholder="例：13:00〜15:00" value="${esc(b.eventTime)}"></label></div><label class="f ev"><span>場所</span><input name="place" maxlength="120" value="${esc(b.place)}"></label>
  <label class="f"><span data-l="summary"></span>${mic(`<textarea name="summary" id="fs" maxlength="1200">${esc(b.summary)}</textarea>`, 'fs')}</label><label class="f"><span>ひとこと</span>${mic(`<textarea name="comment" id="fc" maxlength="300" style="min-height:76px">${esc(b.comment)}</textarea>`, 'fc')}</label>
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
  f.onsubmit = e => { e.preventDefault(); const i = Object.fromEntries(new FormData(f)); i.id = b.id; i.color = b.color; const uc = $('#uc'); busy(f.querySelector('.main'), '保存中…', async () => { const r = await api('items.save', { item: i, cover: cover && uc && uc.checked ? cover : '', removeCover: remove }); await load(); if (b.id) { await closeBook(); toast('保存しました'); mine(); } else manage(r.id, '登録しました。いまは非公開です。見せる相手を選べます。'); }); };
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
  const el = open('管理者メニュー', `<div class="msg"></div><h3>会員（${u.users.length}人）</h3>${u.users.map(x => `<div class="manage"><b>${esc(x.nickname)}</b> <span class="tag">${x.admin ? '管理者' : x.status === 'stopped' ? '停止中' : x.waiting ? '初回ログイン待ち' : '利用中'}</span><br><small>${esc(x.code)}${x.email ? '　' + esc(x.email) : ''}</small><div class="row"><button class="btn sm" data-tmp="${esc(x.code)}">仮パスワードを送る</button>${x.admin ? '' : `<button class="btn sm" data-st="${esc(x.code)}" data-to="${x.status === 'stopped' ? 'active' : 'stopped'}">${x.status === 'stopped' ? '利用を再開' : '利用を停止'}</button>`}</div></div>`).join('')}
  <details><summary>会員を追加する</summary><form><label class="f"><span>ニックネーム</span><input name="nickname" required maxlength="20"></label><label class="f"><span>メールアドレス</span><input name="email" type="email" required></label><button class="btn main">追加して仮パスワードを送る</button></form></details>
  <h3>公開中の登録（${it.items.length}件）</h3>${it.items.map(b => `<div class="manage"><b>${esc(b.title)}</b><br><small>${esc(b.ownerName)} さん　${VIS[b.visibility]}</small><div class="row"><button class="btn sm" data-un="${esc(b.id)}">非公開に戻す</button></div></div>`).join('') || '<p>ありません。</p>'}<p class="note">「非公開」と「指定した会員」の登録は、ここには表示されません。</p>`);
  const on = (s, f) => el.querySelectorAll(s).forEach(x => x.onclick = () => busy(x, '処理中…', () => f(x.dataset)));
  on('[data-tmp]', async d => { await api('admin.issueTemp', { code: d.tmp }); say('ご本人のメールに仮パスワードを送りました。'); }); on('[data-st]', async d => { await api('admin.status', { code: d.st, status: d.to }); await admin(); }); on('[data-un]', async d => { await api('admin.unpublish', { id: d.un }); await load(); await admin(); });
  const f = el.querySelector('form'); f.onsubmit = e => { e.preventDefault(); busy(f.querySelector('.main'), '送信中…', async () => { await api('admin.addUser', { nickname: f.nickname.value, email: f.email.value }); await admin(); say('追加して、仮パスワードを送りました。'); }); };
}

/* ---------- 使い方 ---------- */
function guide() {
  const g = [['店内を歩く', ['床の矢印を押すと、そこへ移動します。看板や「売り場」からも移動できます。', '画面をなぞると、まわりを見渡せます。2本の指かマウスのホイールで拡大できます。']], ['本を手に取る', ['文字の入った背表紙や、表紙の見える本を押します。無地に近い本は棚の飾りです。', '手に取った本は、指でなぞると裏や背も見られます。左上の「＜」で棚に戻ります。']], ['検索と音声入力', ['虫眼鏡を押して、書名・著者・ことばでさがします。', 'マイクを押すと声で入力できます。話の途中で間が空いても聞き続け、もう一度押すと止まります。']], ['しおり', ['「しおりをはさむ」を押した本は、右上のしおりから開けます。ログインすると、別の端末でも使えます。']], ['読み上げ', ['本を開いて「読み上げる」を押します。会員はGeminiの声、それ以外の方は端末の声になります。']], ['店員に相談（AI）', ['ふだんは「日々の暮らしをサポート」と、思考レベル「低」で十分です。', 'じっくり比べたいときは、思考レベルの「高」を選びます。返事に時間がかかります。', '「自動モード」では、相談の内容に合わせて思考レベルが決まります。', 'AIの答えは間違うことがあります。大事なことはご自身で確かめてください。']], ['写真から登録', ['メニューの「本・イベントを登録」で、表紙やチラシを撮ると、タイトルや日時が自動で入ります。', '黄色の欄は読み取りに自信がない部分です。']], ['公開の設定', ['登録した直後は、必ず「非公開（自分だけ）」です。', '「公開管理」で、指定した会員・登録会員・全体から選べます。スイッチで公開と非公開を切り替えられます。', '家族や友人を指定するには、相手の会員番号かメールアドレスを入力します。']], ['共有', ['本を開いて「共有する」を押すと、LINEなどでリンクを送れます。リンクを送っても、公開範囲の外の人には見えません。']], ['パスワード', ['初回は、メールの仮パスワードでログインし、自分のパスワードに変えます。', '忘れたときは、ログイン画面の「パスワードを忘れた」から再発行できます。目のマークで文字を確認できます。']]];
  open('使い方ガイド', `<div class="guide">${g.map(([t, l]) => `<h3>${t}</h3><ul>${l.map(x => `<li>${x}</li>`).join('')}</ul>`).join('')}</div>`);
}
const ACT = { guide, add: () => editor(), addEvent: () => editor({}, 'event'), mine, ai: aiSettings, shareShop: () => share(null), password, admin, logout: () => signOut(), login: () => login() };
$('#bShelf').onclick = shelves; $('#bSearch').onclick = search; $('#bMark').onclick = marks; $('#bMenu').onclick = menu; $('#bClerk').onclick = clerk;
$('#logo').onclick = async () => { await closeBook(); if (S.shop) S.shop.goTo('entrance'); };

/* ---------- 開店 ---------- */
let wanted = new URLSearchParams(location.search).get('item');
function afterLink() { if (!wanted) return; const b = S.books.find(x => x.id === wanted); if (b) { wanted = ''; setTimeout(() => showBook(b), 500); return true; } }
async function film(v) { // assets/xxx.mp4 または drive:ファイル名
  if (!v) return ''; if (!/^drive:/.test(v)) return v; const r = await api('asset.get', { id: v.slice(6) }); return URL.createObjectURL(new Blob([Uint8Array.from(atob(r.data), c => c.charCodeAt(0))], { type: r.mime }));
}
const video = src => Object.assign(document.createElement('video'), { src, muted: true, playsInline: true, autoplay: true });
function credit() { const c = $('#credit'); c.textContent = C.VIDEO_CREDIT; c.hidden = !C.VIDEO_CREDIT; }
async function entrance() {
  let src; try { src = await film(C.ENTRANCE_VIDEO); } catch (e) { return; } if (!src || wanted) return;
  const v = video(src), veil = $('#veil'), sk = $('#skip');
  await new Promise(ok => { v.onended = v.onerror = ok; sk.onclick = ok; const t = setTimeout(ok, 9000); v.onplaying = () => { clearTimeout(t); veil.classList.add('film'); sk.hidden = false; }; veil.prepend(v); v.play().catch(ok); }); sk.hidden = true;
}
(async () => {
  const wait = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);
  const chars = SAMPLE_BOOKS.map(b => b.title + b.author).join('') + SHELVES.map(s => s.name).join('') + '年の瀬に開きたい本書林';
  await wait(document.fonts.load('700 40px "Shippori Mincho"', chars).then(f => Promise.all([document.fonts.load('800 40px "Shippori Mincho"', chars), document.fonts.load('600 40px "Shippori Mincho"', chars)])).catch(() => {}), 4000);
  try {
    const { Store } = await import('./js/store3d.js');
    S.shop = new Store($('#shop'), $('#hero'), { getCover, onBook: showBook, onAct: a => ACT[a] && ACT[a](), onHover(b, x, y) { const t = $('#tip'); t.hidden = !b; if (b) { t.textContent = b.title; t.style.left = Math.max(90, Math.min(innerWidth - 90, x)) + 'px'; t.style.top = Math.max(60, y) + 'px'; } } });
    S.books = C.SHOW_SAMPLE_BOOKS ? SAMPLE_BOOKS : []; S.shop.setBooks(S.books);
  } catch (e) { console.error(e); $('#bar').style.background = '#efe2ca'; toast('この端末では3Dを表示できません。「売り場」の一覧から本を選べます。'); }
  const data = online() ? (async () => { if (hasToken()) try { S.me = await api('auth.me'); if (S.me.mustChange) { S.me = null; setToken(''); } } catch (e) { if (e.code !== 'NETWORK') S.me = null; } if (S.me) await signedIn(); else await load(); })() : null;
  await entrance(); if (wanted && data) await wait(data, 12000);
  $('#veil').classList.add('off'); setTimeout(() => $('#veil').remove(), 1000);
  if (C.WINDOW_VIDEO && S.shop) film(C.WINDOW_VIDEO).then(s => { const v = video(s); v.loop = true; v.oncanplay = () => { v.oncanplay = null; S.shop.setView(v); credit(); }; v.play().catch(() => addEventListener('pointerdown', () => v.play(), { once: true })); }).catch(e => console.warn('窓の映像を表示できません', e));
  if (data) await data.catch(() => {});
  if (wanted && !afterLink()) { if (!S.me && online()) login('in', 'この共有リンクは、公開相手だけが見られます。心当たりのある方はログインしてください。'); else { toast('このリンクの本は、見つからないか公開されていません。'); wanted = ''; } }
  else if (!store.get('seen', false) && !S.cur) { store.set('seen', true); toast('床の矢印で移動、なぞって見回せます。気になる本を押してみてください。'); }
})();
