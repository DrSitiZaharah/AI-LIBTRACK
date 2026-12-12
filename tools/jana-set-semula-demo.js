/* Jana supabase/set-semula-demo.sql: set semula Data Demonstrasi dalam awan.
   - Memadam semua rekod (tugasan, log, peringatan, simulasi, hantaran…) KECUALI akaun pengguna & tetapan sekolah.
   - Menjana semula Data Demonstrasi dengan tarikh relatif kepada hari ini.
   - Akaun demo dikembalikan kepada data asal, tetapi telefon & e-mel notifikasi yang telah diubah dikekalkan.
   - Akaun log masuk (Supabase Auth) dan kata laluan tidak disentuh.
   Guna: node tools/jana-set-semula-demo.js  →  jalankan fail SQL itu di Supabase (SQL Editor atau CLI). */
'use strict';
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const ctx = { console, Date, Math, JSON, crypto: require('crypto').webcrypto, TextEncoder };
vm.createContext(ctx);
for (const f of ['js/util.js', 'js/db.js', 'js/seed.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
const d = vm.runInContext('Seed.build()', ctx);
const TABLES = vm.runInContext('TABLES', ctx);
const q = s => s == null ? 'null' : `'${String(s).replace(/'/g, "''")}'`;

const KEKAL = ['pengguna', 'tetapan'];
const biasa = [], pengguna = [], tetapan = [];
for (const t of TABLES) for (const r0 of d[t]) {
  const r = { ...r0 };
  if (t === 'pengguna') { delete r.kata_laluan_awal; delete r.salt; delete r.hash; }
  const sek = r.sekolah_id || (t === 'sekolah' ? r.id : null);
  const v = `(${q(t)},${q(r.id)},${q(sek)},${q(JSON.stringify(r))}::jsonb)`;
  (t === 'pengguna' ? pengguna : t === 'tetapan' ? tetapan : biasa).push(v);
}

const sql = `-- AI-LIBTRACK — Set semula Data Demonstrasi (dijana ${new Date().toISOString()})
-- Akaun pengguna, kata laluan dan tetapan sekolah dikekalkan.
begin;

delete from public.rekod where jadual not in (${KEKAL.map(q).join(', ')});

insert into public.rekod (jadual, id, sekolah_id, data) values
${biasa.join(',\n')};

-- Akaun demo: data asal, kekalkan telefon & e-mel notifikasi yang telah ditetapkan
insert into public.rekod (jadual, id, sekolah_id, data) values
${pengguna.join(',\n')}
on conflict (jadual, id) do update set
  data = excluded.data || jsonb_strip_nulls(jsonb_build_object(
    'telefon', public.rekod.data->'telefon',
    'emel_notifikasi', public.rekod.data->'emel_notifikasi')),
  dikemaskini = now();

-- Tetapan sekolah: kekalkan yang sedia ada (Mod Produksi, e-mel aktif, ambang KPI)
insert into public.rekod (jadual, id, sekolah_id, data) values
${tetapan.join(',\n') || "('tetapan','__tiada__',null,'{}'::jsonb)"}
on conflict (jadual, id) do nothing;
delete from public.rekod where jadual = 'tetapan' and id = '__tiada__';

commit;

select 'Data Demonstrasi telah diset semula: ' || count(*) || ' rekod' as hasil from public.rekod;
`;
fs.writeFileSync(path.join(root, 'supabase', 'set-semula-demo.sql'), sql);
console.log(`supabase/set-semula-demo.sql dijana: ${biasa.length} rekod data, ${pengguna.length} akaun demo, ${tetapan.length} tetapan.`);

/* Mod tambahan: node tools/jana-set-semula-demo.js --tambah
   Hanya MENAMBAH Data Demonstrasi bagi modul baharu (tiada rekod sedia ada dipadam atau ditimpa). */
if (process.argv.includes('--tambah')) {
  const BARU = vm.runInContext('JADUAL_BAHARU', ctx);
  const v = [...BARU.map(t => [t, d[t]]), ['program_nilam', d.program_nilam.filter(r => r.id.startsWith('NL-H'))]].flatMap(([t, rows]) => rows.map(r => `(${q(t)},${q(r.id)},${q(r.sekolah_id)},${q(JSON.stringify(r))}::jsonb)`));
  const bid = d.aktiviti_pss.map(a => `when ${q(a.id)} then ${q(a.bidang)}`).join(' ');
  fs.writeFileSync(path.join(root, 'supabase', 'tambah-modul-baharu.sql'), `-- AI-LIBTRACK — Tambah Data Demonstrasi modul 4 bahagian (dijana ${new Date().toISOString()})
begin;
insert into public.rekod (jadual, id, sekolah_id, data) values
${v.join(',\n')}
on conflict (jadual, id) do nothing;
-- Bidang aktiviti demo (Galakan Membaca / Literasi Maklumat) jika belum ditetapkan
update public.rekod set data = data || jsonb_build_object('bidang', case id ${bid} end), dikemaskini = now()
 where jadual = 'aktiviti_pss' and not (data ? 'bidang') and id in (${d.aktiviti_pss.map(a => q(a.id)).join(',')});
commit;
select jadual, count(*) from public.rekod where jadual in (${[...BARU, 'program_nilam'].map(q).join(',')}) group by jadual order by jadual;
`);
  console.log(`supabase/tambah-modul-baharu.sql dijana: ${v.length} rekod modul baharu.`);
}
