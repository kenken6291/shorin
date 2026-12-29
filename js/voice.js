// 音声入力・読み上げ
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canListen = !!SR;
let active = null;

/**
 * 言葉の間が空いても途切れない音声入力。
 * ブラウザが勝手に終了しても、止めるまで自動で聞き直す。silence秒まったく声がなければ終了（0で無効）。
 */
export function listen({ onText, onState, silence = 25 }) {
  if (active) active.stop();
  if (!SR) { onState('unsupported'); return null; }
  let done = '', live = '', piece = '', want = true, timer = 0, quick = 0, began = 0, rec;
  const join = (a, b) => a + (a && b && /[A-Za-z0-9]$/.test(a) && /^[A-Za-z0-9]/.test(b) ? ' ' : '') + b;
  const calm = () => { clearTimeout(timer); if (silence > 0) timer = setTimeout(() => me.stop('silence'), silence * 1000); };
  const start = () => {
    rec = new SR(); rec.lang = 'ja-JP'; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1; began = Date.now();
    rec.onresult = e => {
      const fin = []; live = '';
      for (let i = 0; i < e.results.length; i++) {
        const t = e.results[i][0].transcript.trim(); if (!t) continue;
        if (!e.results[i].isFinal) { live = join(live, t); continue; }
        // Androidでは同じ言葉が伸びながら何度も確定するため、前の結果を置き換える
        const last = fin[fin.length - 1]; if (last && t.startsWith(last)) fin[fin.length - 1] = t; else if (!(last && last.startsWith(t))) fin.push(t);
      }
      piece = fin.reduce(join, ''); if (live && piece && live.startsWith(piece)) live = live.slice(piece.length);
      quick = 0; calm(); onText(join(join(done, piece), live), !live);
    };
    rec.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') me.stop('denied'); else if (e.error === 'audio-capture') me.stop('nomic'); }; // no-speech / network / aborted は onend で再開
    rec.onend = () => { done = join(done, join(piece, live)); piece = live = ''; if (!want) return; quick = Date.now() - began < 800 ? quick + 1 : 0; if (quick > 6) return me.stop('error'); setTimeout(() => { if (want) try { start(); } catch (_) { me.stop('error'); } }, quick ? 400 : 120); };
    rec.start();
  };
  const me = { stop(why = 'user') { if (!want) return; want = false; clearTimeout(timer); try { rec.stop(); } catch (_) {} if (active === me) active = null; onState('stopped', why); } };
  active = me; try { start(); } catch (_) { me.stop('error'); return null; } calm(); onState('listening'); return me;
}
export const stopListening = () => active && active.stop();

/** 読み上げに前置きが混ざらないように整える（GAS側の cleanNarration_ と同じ考え方） */
export function cleanNarration(s) {
  let t = String(s || '').replace(/[*_#`>]+/g, '').replace(/https?:\/\/\S+/g, '').trim();
  const heads = [
    /^(?:はい|承知(?:いた)?しました|かしこまりました)[、。!！\s]+/,
    /^(?:それでは|では)?[、\s]*(?:以下|次|下記|こちら|この)(?:の)?(?:文章|テキスト|文|内容|原稿|あらすじ|セリフ)?を[^。\n:：]{0,40}(?:読み上げ|朗読|音読|ナレーション|読み)[^。\n:：]{0,20}[。:：\n]\s*/,
    /^[^。\n:：]{0,60}(?:読み上げて|朗読して|音読して|読んで)(?:ください|下さい|ね)[。\n:：!！]*\s*/
  ];
  for (let i = 0; i < 6; i++) { const b = t; heads.forEach(r => { t = t.replace(r, ''); }); t = t.trim(); if (b === t) break; }
  return t.slice(0, 900);
}

const audio = new Audio(); let url = '', job = 0, over = () => {};
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
/** ボタンを押した瞬間に呼ぶ（iPhoneは、押した直後でないと音を出せないため） */
export function primeAudio() { audio.src = SILENT; const p = audio.play(); if (p) p.catch(() => {}); }
export function stopAudio() { job++; audio.pause(); audio.onended = null; if (window.speechSynthesis) speechSynthesis.cancel(); const f = over; over = () => {}; f(); }
export function begin() { stopAudio(); primeAudio(); return job; }
export async function playData(id, { mime, data }, end) {
  if (id !== job) return; if (url) URL.revokeObjectURL(url);
  url = URL.createObjectURL(new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], { type: mime }));
  over = end; audio.src = url; audio.onended = () => { over = () => {}; end(); }; await audio.play();
}
export function playDevice(id, text, end) {
  if (id !== job) return true; if (!window.speechSynthesis) return false;
  const u = new SpeechSynthesisUtterance(text); u.lang = 'ja-JP'; u.rate = .95; const v = speechSynthesis.getVoices().find(x => x.lang.replace('_', '-') === 'ja-JP'); if (v) u.voice = v;
  over = end; u.onend = u.onerror = () => { if (id === job) { over = () => {}; end(); } }; speechSynthesis.speak(u); return true;
}
