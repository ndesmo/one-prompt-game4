// HTML overlays: prompt, notes, keypad, notebook, subtitles, title and ending.
import { NOTES, thought } from './story.js';

const $ = (id) => document.getElementById(id);

export class UI {
  constructor(game) {
    this.game = game;
    this.open = null; // 'note' | 'keypad' | 'book' | null
    this.read = [];   // ids in order read
    this.extra = {};  // id -> {title, canvas}
    this.toastT = 0; this.subT = 0;
    this.code = '';
    this.onCode = null;
    this.openedAt = 0;

    const keys = $('keys');
    for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✕']) {
      const b = document.createElement('button'); b.textContent = k; b.dataset.k = k;
      b.addEventListener('click', (e) => { e.stopPropagation(); this.key(k); });
      keys.appendChild(b);
    }
    $('note').addEventListener('click', () => { if (performance.now() - this.openedAt > 250) this.close(); });
    $('keypad').addEventListener('click', (e) => { if (e.target === $('keypad')) this.close(); });
    $('book').addEventListener('click', (e) => { if (e.target === $('book')) this.close(); });
    $('tbook').addEventListener('click', (e) => { e.stopPropagation(); this.toggleBook(); });
  }

  prompt(text, key) {
    const p = $('prompt'), c = $('cross');
    if (!text) { p.classList.remove('on'); c.classList.remove('on'); return; }
    const html = (key && !this.game.touch ? `<b>${key}</b>` : '') + text;
    if (p._h !== html) { p.innerHTML = html; p._h = html; }
    p.classList.add('on'); c.classList.add('on');
  }
  dialHint(text) { const d = $('dialhint'); if (text) { d.textContent = text; d.classList.add('on'); } else d.classList.remove('on'); }
  toast(text, secs = 4.5) { const t = $('toast'); t.textContent = text; t.classList.add('on'); this.toastT = secs; }
  sub(text, secs = 4) { const t = $('sub'); t.textContent = text; t.classList.add('on'); this.subT = secs; }
  hint(text) { $('hint').textContent = text || ''; }
  tick(dt) {
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) $('toast').classList.remove('on'); }
    if (this.subT > 0) { this.subT -= dt; if (this.subT <= 0) $('sub').classList.remove('on'); }
  }
  fade(v, secs) { const f = $('fade'); if (secs !== undefined) f.style.transitionDuration = secs + 's'; f.style.opacity = v; }

  _show(id) {
    this.open = id; this.openedAt = performance.now();
    $(id).classList.add('on');
    this.game.releasePointer();
  }
  close() {
    if (!this.open) return;
    $(this.open).classList.remove('on');
    const was = this.open; this.open = null;
    if (was === 'note') this.game.sound.paper();
    this.game.grabPointer();
  }

  note(id) {
    const n = NOTES[id];
    if (!this.read.includes(id)) this.read.push(id);
    $('paper').className = n.kind;
    $('ptitle').textContent = n.title;
    $('pbody').textContent = n.text;
    $('pclose').textContent = this.game.touch ? 'tap to put down' : 'click or E to put down';
    this.game.sound.paper();
    this._show('note');
  }
  // A picture (canvas) the player examined, kept in the notebook too.
  picture(id, title, canvas) {
    this.extra[id] = { title, canvas };
    if (!this.read.includes(id)) this.read.push(id);
    $('paper').className = 'gauge';
    $('ptitle').textContent = '';
    const b = $('pbody'); b.textContent = '';
    const img = document.createElement('img'); img.src = canvas.toDataURL(); b.appendChild(img);
    $('pclose').textContent = '';
    this._show('note');
  }

  keypad(onCode) {
    this.code = ''; this.onCode = onCode; $('kdisp').textContent = '····'; $('kdisp').classList.remove('bad');
    this._show('keypad');
  }
  key(k) {
    if (this.open !== 'keypad') return;
    const d = $('kdisp');
    if (k === '✕') { this.close(); return; }
    if (k === '⌫') { this.code = this.code.slice(0, -1); this.game.sound.tick(); }
    else if (this.code.length < 4) { this.code += k; this.game.sound.beep(700 + Number(k) * 40, 0.07); }
    d.classList.remove('bad');
    d.textContent = (this.code + '····').slice(0, 4);
    if (this.code.length === 4) {
      const ok = this.onCode(this.code);
      if (ok) { this.game.sound.accept(); setTimeout(() => this.close(), 350); }
      else { d.classList.add('bad'); this.game.sound.deny(); const c = this.code; setTimeout(() => { if (this.code === c) { this.code = ''; d.textContent = '····'; d.classList.remove('bad'); } }, 700); }
    }
  }

  toggleBook() {
    if (this.open === 'book') { this.close(); return; }
    if (this.open) return;
    const list = $('blist'); list.textContent = '';
    const th = document.createElement('div'); th.id = 'bthought'; th.textContent = thought(this.game.S); list.appendChild(th);
    const show = (id) => {
      const body = $('bbody'); body.textContent = '';
      [...list.children].forEach((c) => c.classList.toggle('sel', c.dataset.id === id));
      if (this.extra[id]) { const img = document.createElement('img'); img.src = this.extra[id].canvas.toDataURL(); body.appendChild(img); }
      else body.textContent = NOTES[id].text;
    };
    if (!this.read.length) $('bbody').textContent = 'Nothing read yet.';
    for (const id of this.read) {
      const d = document.createElement('div'); d.dataset.id = id;
      d.textContent = this.extra[id] ? this.extra[id].title : NOTES[id].title;
      d.addEventListener('click', (e) => { e.stopPropagation(); show(id); });
      list.appendChild(d);
    }
    if (this.read.length) show(this.read[this.read.length - 1]);
    this.game.sound.paper();
    this._show('book');
  }

  hideTitle() { const t = $('title'); t.style.opacity = 0; t.style.pointerEvents = 'none'; setTimeout(() => (t.style.display = 'none'), 1700); }
  showEnd() { const e = $('end'); e.style.display = 'flex'; requestAnimationFrame(() => (e.style.opacity = 1)); }
}
