'use strict';
/* AI-LIBTRACK — utiliti am: tarikh, keselamatan HTML, komponen UI asas */

const BULAN = ['Januari','Februari','Mac','April','Mei','Jun','Julai','Ogos','September','Oktober','November','Disember'];
const HARI = ['Ahad','Isnin','Selasa','Rabu','Khamis','Jumaat','Sabtu'];

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function today0() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
function ymd(d) { d = new Date(d); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function hariIni() { return ymd(today0()); }
function bulanIni() { return hariIni().slice(0, 7); }
function tambahHari(n, base) { const d = base ? new Date(base + 'T00:00:00') : today0(); d.setDate(d.getDate() + n); return ymd(d); }
function tambahBulan(n, base) { const d = base ? new Date(base + '-01T00:00:00') : today0(); d.setDate(1); d.setMonth(d.getMonth() + n); return ymd(d).slice(0, 7); }
function bezaHari(a, b) { return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000); }
function parseT(s) { return new Date(String(s).length <= 10 ? s + 'T00:00:00' : s); }
function fmtT(s) { if (!s) return '—'; const d = parseT(s); if (isNaN(d)) return esc(s); return `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`; }
function fmtPendek(s) { if (!s) return '—'; const d = parseT(s); if (isNaN(d)) return esc(s); return `${d.getDate()} ${BULAN[d.getMonth()].slice(0, 3)} ${String(d.getFullYear()).slice(2)}`; }
function namaPendek(n) { const w = String(n || '').split(' ').filter(x => !/^(encik|puan|cik|tuan|haji|hajah|hj\.?|dr\.?)$/i.test(x)); const i = w.findIndex(x => /^(bin|binti|bt|a\/l|a\/p)$/i.test(x)); return (i > 0 ? w.slice(0, i) : w.slice(0, 2)).join(' ') || n; }
function fmtPendekN(s) { return `<span class="nowrap">${fmtPendek(s)}</span>`; }
function fmtMasaPendek(s) { if (!s) return '—'; const d = new Date(s); if (isNaN(d)) return esc(s); return `<span class="nowrap">${fmtPendek(ymd(d))}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}</span>`; }
function akaunDemo(u = Auth.user) { return !!u && /@demo\.ailibtrack\.my$/i.test(u.emel || ''); }
function fmtMasa(s) { if (!s) return '—'; const d = new Date(s); if (isNaN(d)) return esc(s); return `${fmtT(ymd(d))}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }
function fmtBulan(ym) { if (!ym) return '—'; const [y, m] = ym.split('-'); return `${BULAN[+m - 1]} ${y}`; }
function tarikhPenuh() { const d = new Date(); return `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`; }
function pct(a, b) { return b ? Math.round((a / b) * 1000) / 10 : 0; }
/** Prestasi: pustaka eksport (PDF ~100 KB, Excel ~200 KB) dimuat hanya apabila diperlukan. */
const Pustaka = {
  _janji: {},
  skrip(url) {
    return this._janji[url] ??= new Promise((ok, ng) => {
      const s = document.createElement('script'); s.src = url; s.async = true;
      s.onload = ok; s.onerror = () => { delete this._janji[url]; ng(new Error('Pustaka tidak dapat dimuatkan (semak sambungan internet).')); };
      document.head.appendChild(s);
    });
  },
  async excel() { if (!window.XLSX) await this.skrip('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'); },
  async pdf() {
    if (!window.jspdf) await this.skrip('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
    if (!window.jspdf?.jsPDF?.API?.autoTable) await this.skrip('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js');
  },
};
function ic(n, cls = '') { return `<i data-lucide="${n}" class="ic ${cls}"></i>`; }
function sembunyiTel(t) { t = String(t || ''); return t.length > 6 ? t.slice(0, 5) + '****' + t.slice(-3) : t; }
function sembunyiEmel(e) { e = String(e || ''); const [a, b] = e.split('@'); return b ? a.slice(0, 2) + '***@' + b : e; }

const STATUS_TUGASAN = ['Belum Mula', 'Sedang Dilaksanakan', 'Menunggu Pengesahan', 'Perlu Penambahbaikan', 'Selesai dan Disahkan'];
const KATEGORI_TUGASAN = ['Perancangan', 'Pengurusan Koleksi', 'Program NILAM', 'Literasi', 'Teknologi Digital', 'Dokumentasi', 'Laporan', 'Inovasi', 'Fizikal PSS', 'Pembangunan Kapasiti'];
const KEUTAMAAN = ['Tinggi', 'Sederhana', 'Rendah'];
const KATEGORI_EVIDEN = ['Laporan Aktiviti', 'Minit Mesyuarat', 'Gambar Aktiviti', 'Rekod NILAM', 'Rekod Koleksi & Inventori', 'Senarai Kehadiran', 'Perancangan & Takwim', 'Surat & Pekeliling', 'Data & Statistik', 'Lain-lain'];

function tone(s) {
  return ({
    'Selesai dan Disahkan': 'ok', 'Disahkan': 'ok', 'Selesai': 'ok', 'DIHANTAR': 'ok', 'Sedang Dilaksanakan': 'info', 'Diluluskan': 'ok',
    'Menunggu Pengesahan': 'gold', 'Belum Disemak': 'gold', 'Menunggu Kelulusan PGB': 'gold', 'Permohonan Baharu': 'gold', 'Terbuka': 'gold', 'Dijadualkan': 'info',
    'Perlu Penambahbaikan': 'warn', 'Perlu Pembetulan': 'warn', 'SIMULASI': 'neutral', 'Belum Mula': 'neutral', 'Dirancang': 'neutral',
    'GAGAL': 'err', 'Ditolak': 'err', 'DISEKAT': 'err', 'Lewat': 'err',
  })[s] || (String(s).startsWith('DIHANTAR') ? 'ok' : String(s).startsWith('DISEKAT') ? 'err' : String(s).startsWith('SIMULASI') ? 'neutral' : 'neutral');
}
function badge(text, t) { return `<span class="badge b-${t || tone(text)}">${esc(text)}</span>`; }
function progress(n) { n = Math.max(0, Math.min(100, +n || 0)); return `<div class="prog" title="${n}%"><span style="width:${n}%"></span></div><small class="muted">${n}%</small>`; }
function demoTag(r) { return r && r.demo ? '<span class="tag-demo">Data Demonstrasi</span>' : (r && r.simulasi ? '<span class="tag-demo sim">Simulasi</span>' : ''); }

const UI = {
  icons() { try { if (window.lucide) window.lucide.createIcons(); } catch (e) { /* ikon tidak kritikal */ } },
  toast(msg, type = 'ok') {
    const root = document.getElementById('toast-root');
    const el = document.createElement('div');
    el.className = 'toast t-' + type;
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => el.classList.add('out'), 3800);
    setTimeout(() => el.remove(), 4300);
  },
  modal({ tajuk, isi, butang = [], lebar = '' }) {
    const root = document.getElementById('modal-root');
    const wrap = document.createElement('div');
    wrap.className = 'modal-bg';
    wrap.innerHTML = `<div class="modal ${lebar}" role="dialog" aria-modal="true" aria-label="${esc(tajuk)}">
      <div class="modal-h"><h3>${esc(tajuk)}</h3><button class="icon-btn" data-x aria-label="Tutup">${ic('x')}</button></div>
      <div class="modal-b">${isi}</div>
      <div class="modal-f">${butang.map((b, i) => `<button class="btn ${b.kelas || ''}" data-b="${i}">${b.label}</button>`).join('')}<button class="btn ghost" data-x>Tutup</button></div>
    </div>`;
    root.appendChild(wrap);
    // Kebolehcapaian (WCAG 2.1.2, 2.4.3): Escape menutup, fokus kekal dalam dialog, fokus kembali kepada pembuka
    const pembuka = document.activeElement;
    const close = () => { wrap.remove(); if (pembuka && document.contains(pembuka)) pembuka.focus(); };
    wrap.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return;
      const F = [...wrap.querySelectorAll('button,a[href],input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])')].filter(x => x.offsetParent !== null);
      if (!F.length) return;
      if (e.shiftKey && document.activeElement === F[0]) { e.preventDefault(); F[F.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === F[F.length - 1]) { e.preventDefault(); F[0].focus(); }
    });
    wrap.querySelectorAll('[data-x]').forEach(b => b.onclick = close);
    wrap.addEventListener('mousedown', e => { if (e.target === wrap) close(); });
    butang.forEach((b, i) => {
      wrap.querySelector(`[data-b="${i}"]`).onclick = async () => {
        try { await b.onClick(close, wrap.querySelector('.modal')); }
        catch (err) { UI.toast(err.message || String(err), 'err'); }
      };
    });
    UI.icons();
    const f = wrap.querySelector('input,select,textarea') || wrap.querySelector('.modal-f .btn') || wrap.querySelector('[data-x]');
    if (f) setTimeout(() => f.focus(), 50);
    return { close, el: wrap.querySelector('.modal') };
  },
  sahkan(msg, label = 'Teruskan') {
    return new Promise(res => {
      const m = UI.modal({ tajuk: 'Pengesahan', isi: `<p>${esc(msg)}</p>`, butang: [{ label, kelas: 'primary', onClick: c => { c(); res(true); } }] });
      m.el.querySelectorAll('[data-x]').forEach(b => b.addEventListener('click', () => res(false)));
    });
  },
  data(el) {
    const o = {};
    el.querySelectorAll('[name]').forEach(f => {
      if (f.type === 'checkbox') o[f.name] = f.checked;
      else if (f.type === 'number' || f.type === 'range') o[f.name] = f.value === '' ? null : Number(f.value);
      else if (f.type !== 'file') o[f.name] = f.value.trim();
    });
    return o;
  },
  pilihan(arr, sel) { return arr.map(v => { const [val, lab] = Array.isArray(v) ? v : [v, v]; return `<option value="${esc(val)}" ${val === sel ? 'selected' : ''}>${esc(lab)}</option>`; }).join(''); },
};

function wajib(o, medan) {
  for (const [k, label] of medan) if (o[k] === '' || o[k] == null) throw new Error(`${label} wajib diisi.`);
}
