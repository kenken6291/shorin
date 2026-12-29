// GASとの通信。Content-Type を text/plain にして、GASで扱えない事前確認(CORS)を避ける
const C = window.SHORIN_CONFIG, KEY = 'shorin.token';
export const store = {
  get(k, d) { try { const v = localStorage.getItem('shorin.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { v === undefined ? localStorage.removeItem('shorin.' + k) : localStorage.setItem('shorin.' + k, JSON.stringify(v)); } catch (e) { /* 保存できない環境では何もしない */ } }
};
export const online = () => /^https?:\/\//.test(C.GAS_API_URL || '');
let token = store.get('token', '');
export const hasToken = () => !!token;
export function setToken(t) { token = t || ''; store.set('token', token || undefined); }
export class ApiError extends Error { constructor(code, m) { super(m); this.code = code; } }
let onLost = () => {};
export const whenLost = f => { onLost = f; };

export async function api(action, data = {}) {
  if (!online()) throw new ApiError('OFFLINE', 'この機能は、GASを設定すると使えます（いまは見本モードです）。');
  let j;
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 150000);
  try {
    const r = await fetch(C.GAS_API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({}, data, { action, token })), redirect: 'follow', signal: stop.signal });
    j = await r.json();
  } catch (e) { throw new ApiError('NETWORK', 'サーバーにつながりません。通信状態と、config.js のURL・GASの公開設定（アクセス：全員）をご確認ください。'); } finally { clearTimeout(timer); }
  if (j.ok) return j.data;
  if (j.error.code === 'LOGIN_REQUIRED' && token) { setToken(''); onLost(); }
  throw new ApiError(j.error.code, j.error.message);
}
