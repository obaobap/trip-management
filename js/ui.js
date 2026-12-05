// 画面の共通部品（要素の取得、文字のエスケープ、通知、下から出るシート）

export const $ = (sel, el = document) => el.querySelector(sel);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { el.hidden = true; }, 2200);
}

// ---------- シート ----------
let onSheetClose = null;
const cleanups = [];

// シートを閉じるたびに必ず呼ぶ後片付け（写真の URL 解放など）
export function onSheetCleanup(fn) { cleanups.push(fn); }

export function openSheet(html, onClose) {
  $('#sheet-body').innerHTML = html;
  $('#sheet').hidden = false;
  $('#sheet .sheet').scrollTop = 0;
  document.body.classList.add('no-scroll');
  onSheetClose = onClose || null;
  $('#sheet-body').querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => closeSheet()));
}

// runCallback=false のときは、開いたときに渡した onClose を呼ばない
export function closeSheet(runCallback = true) {
  $('#sheet').hidden = true;
  document.body.classList.remove('no-scroll');
  const cb = onSheetClose;
  onSheetClose = null;
  $('#sheet-body').innerHTML = '';
  cleanups.forEach((fn) => fn());
  if (cb && runCallback) cb();
}
