-- =====================================================================
-- AI-LIBTRACK — Skema Pangkalan Data Supabase PostgreSQL (mod produksi)
-- Jalankan dalam Supabase SQL Editor. Struktur sepadan dengan js/db.js.
-- Pengasingan data antara sekolah dikuatkuasakan melalui Row Level Security (RLS).
-- =====================================================================
create extension if not exists pgcrypto;

-- ---------- Teras ----------
create table sekolah (
  id uuid primary key default gen_random_uuid(),
  kod text not null unique check (char_length(kod) between 3 and 10),
  nama text not null, daerah text, negeri text not null,
  jenis text not null default 'Sekolah Menengah' check (jenis in ('Sekolah Menengah','Sekolah Rendah')),
  bil_murid int check (bil_murid >= 0),
  dicipta timestamptz not null default now()
);

create table peranan_pengguna (
  id text primary key check (id in ('PGB','GPM','ADMIN')),
  nama text not null, keterangan text
);
insert into peranan_pengguna values
  ('PGB','Pengetua / Guru Besar','Memantau prestasi PSS, menetapkan tugasan, mengesahkan eviden dan meluluskan intervensi.'),
  ('GPM','Guru Perpustakaan dan Media','Melaksanakan tugasan, memuat naik eviden, mengurus aktiviti PSS dan program NILAM.'),
  ('ADMIN','Pentadbir Sistem','Mengurus akaun, sekolah, integrasi, keselamatan dan log audit.');

-- Profil pengguna dipautkan kepada auth.users (Supabase Auth mengurus kata laluan)
create table pengguna (
  id uuid primary key references auth.users(id) on delete cascade,
  sekolah_id uuid not null references sekolah(id),
  nama text not null, emel text not null unique,
  peranan text not null references peranan_pengguna(id),
  jawatan text, telefon text check (telefon is null or telefon ~ '^\+?[0-9]{9,15}$'),
  aktif boolean not null default true,
  dicipta timestamptz not null default now()
);

-- Fungsi pembantu RLS
create or replace function public.sekolah_saya() returns uuid language sql stable security definer set search_path = public as
$$ select sekolah_id from pengguna where id = auth.uid() and aktif $$;
create or replace function public.peranan_saya() returns text language sql stable security definer set search_path = public as
$$ select peranan from pengguna where id = auth.uid() and aktif $$;

-- ---------- Tugasan ----------
create table tugasan (
  id uuid primary key default gen_random_uuid(),
  sekolah_id uuid not null references sekolah(id),
  nama text not null check (char_length(nama) <= 150),
  keterangan text, kategori text not null,
  pegawai_id uuid not null references pengguna(id),
  tarikh_mula date not null, tarikh_akhir date not null,
  keutamaan text not null default 'Sederhana' check (keutamaan in ('Tinggi','Sederhana','Rendah')),
  status text not null default 'Belum Mula' check (status in ('Belum Mula','Sedang Dilaksanakan','Menunggu Pengesahan','Perlu Penambahbaikan','Selesai dan Disahkan')),
  kemajuan int not null default 0 check (kemajuan between 0 and 100),
  catatan_gpm text, maklum_balas_pgb text, anggaran_siap date,
  tarikh_dihantar date, tarikh_selesai date, tarikh_pengesahan date,
  aktiviti_id uuid,
  dicipta timestamptz not null default now(), dikemaskini timestamptz,
  check (tarikh_akhir >= tarikh_mula)
);
-- Kelewatan dikira automatik daripada tarikh akhir dan status
create view v_tugasan with (security_invoker = true) as
select t.*,
  case when t.status in ('Selesai dan Disahkan','Menunggu Pengesahan') then 0
       else greatest(0, (current_date - t.tarikh_akhir)) end as hari_lewat
from tugasan t;

create table kemajuan_tugasan (
  id uuid primary key default gen_random_uuid(),
  sekolah_id uuid not null references sekolah(id),
  tugasan_id uuid not null references tugasan(id) on delete cascade,
  kemajuan int not null check (kemajuan between 0 and 100), status text not null, catatan text,
  oleh uuid references pengguna(id), masa timestamptz not null default now()
);

-- ---------- Perancangan & PSS ----------
create table perancangan (
  id uuid primary key default gen_random_uuid(), sekolah_id uuid not null references sekolah(id),
  tajuk text not null, tarikh date not null, jenis text, catatan text, sumber text default 'Manual',
  dicipta timestamptz not null default now()
);
create table aktiviti_pss (
  id uuid primary key default gen_random_uuid(), sekolah_id uuid not null references sekolah(id),
  nama text not null, tarikh date, tempat text, objektif text, sasaran text, bil_peserta int check (bil_peserta >= 0),
  aktiviti text, pencapaian text, cabaran text, cadangan text,
  status text not null default 'Dirancang' check (status in ('Dirancang','Selesai')),
  laporan_lengkap boolean not null default false, tugasan_id uuid references tugasan(id),
  dicipta timestamptz not null default now()
);
alter table tugasan add constraint tugasan_aktiviti_fk foreign key (aktiviti_id) references aktiviti_pss(id);

create table koleksi (
  id uuid primary key default gen_random_uuid(), sekolah_id uuid not null references sekolah(id),
  kategori text not null, jumlah int not null check (jumlah >= 0), dipinjam int not null default 0 check (dipinjam >= 0),
  rosak int not null default 0 check (rosak >= 0), lokasi text, check (dipinjam + rosak <= jumlah)
);
-- Statistik pinjaman diagregat bulanan — tiada data peribadi murid
create table pinjaman (
  id uuid primary key default gen_random_uuid(), sekolah_id uuid not null references sekolah(id),
  bulan char(7) not null check (bulan ~ '^\d{4}-\d{2}$'), bil_pinjaman int not null check (bil_pinjaman >= 0),
  bil_pengunjung int not null check (bil_pengunjung >= 0), pinjaman_digital int not null default 0,
  unique (sekolah_id, bulan)
);
create table program_nilam (
  id uuid primary key default gen_random_uuid(), sekolah_id uuid not null references sekolah(id),
  kelas text not null, bulan char(7) not null, bil_murid int not null check (bil_murid > 0),
  jumlah_bacaan int not null check (jumlah_bacaan >= 0), sasaran_per_murid numeric(4,1) not null default 4,
  unique (sekolah_id, kelas, bulan)
);

-- ---------- Eviden ----------
create table eviden (
  id uuid primary key default gen_random_uuid(), sekolah_id uuid not null references sekolah(id),
  nama_fail text not null, laluan_storan text, -- Supabase Storage (bucket peribadi 'eviden')
  jenis text not null check (jenis in ('application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','image/jpeg','image/png')),
  saiz int not null check (saiz <= 5242880), kategori text not null, kategori_cadangan_ai text,
  tugasan_id uuid references tugasan(id), aktiviti_id uuid references aktiviti_pss(id),
  pemilik_id uuid not null references pengguna(id), tarikh_muat_naik timestamptz not null default now(),
  status_semakan text not null default 'Belum Disemak' check (status_semakan in ('Belum Disemak','Disahkan','Perlu Pembetulan')),
  komen_pgb text, sejarah jsonb not null default '[]'
);
create table semakan_eviden (
  id uuid primary key default gen_random_uuid(), sekolah_id uuid not null references sekolah(id),
  eviden_id uuid not null references eviden(id) on delete cascade, keputusan text not null, komen text,
  oleh uuid not null references pengguna(id), masa timestamptz not null default now()
);

-- ---------- KPI (boleh dikonfigurasi) ----------
create table domain_kpi (
  id uuid primary key default gen_random_uuid(), sekolah_id uuid not null references sekolah(id),
  nama text not null, pemberat numeric(5,2) not null check (pemberat between 0 and 100), susunan int not null default 1
);
create table indikator_kpi (
  id uuid primary key default gen_random_uuid(), sekolah_id uuid not null references sekolah(id),
  domain_id uuid not null references domain_kpi(id) on delete cascade, nama text not null,
  sasaran numeric not null check (sasaran > 0), pencapaian numeric, unit text, sumber text not null default 'manual'
);
create table skor_kpi (
  id uuid primary key default gen_random_uuid(), sekolah_id uuid not null references sekolah(id),
  bulan char(7) not null, skor numeric(5,1) not null, skor_domain jsonb, disahkan boolean not null default false,
  disahkan_oleh uuid references pengguna(id), tarikh_sah date, unique (sekolah_id, bulan)
);
-- Jumlah pemberat mesti 100% (disemak semasa pengesahan skor)
create or replace function semak_pemberat() returns trigger language plpgsql as $$
begin
  if new.disahkan and (select coalesce(sum(pemberat),0) from domain_kpi where sekolah_id = new.sekolah_id) <> 100 then
    raise exception 'Jumlah pemberat domain KPI mesti 100%%';
  end if; return new;
end $$;
create trigger trg_semak_pemberat before insert or update on skor_kpi for each row execute function semak_pemberat();

-- ---------- Notifikasi WhatsApp & E-mel ----------
create table persetujuan_notifikasi (
  id uuid primary key default gen_random_uuid(), sekolah_id uuid not null references sekolah(id),
  pengguna_id uuid not null references pengguna(id), saluran text not null check (saluran in ('whatsapp','emel')),
  setuju boolean not null, tarikh timestamptz not null default now(), kaedah text,
  unique (pengguna_id, saluran)
);
create table peringatan (
  id uuid primary key default gen_random_uuid(), sekolah_id uuid not null references sekolah(id),
  tugasan_id uuid references tugasan(id) on delete set null,
  peringkat text not null check (peringkat in ('AWAL','HARI_AKHIR','LEWAT3','LEWAT7','LEWAT14')),
  saluran text not null check (saluran in ('whatsapp','emel','sistem')),
  penerima_id uuid references pengguna(id), penerima text, subjek text, mesej text,
  status text not null, ralat text, cubaan int not null default 0, id_mesej_luar text,
  kunci_unik text not null, masa timestamptz not null default now()
);
-- Pencegahan mesej berulang: satu peringatan berjaya bagi setiap (tugasan, peringkat, saluran)
create unique index peringatan_unik on peringatan (kunci_unik) where status not like 'GAGAL%';
create index peringatan_penerima_hari on peringatan (penerima_id, (masa::date));

create table respons_whatsapp (
  id uuid primary key default gen_random_uuid(), sekolah_id uuid not null references sekolah(id),
  tugasan_id uuid not null references tugasan(id), peringatan_id uuid references peringatan(id),
  respons text not null check (respons in ('SELESAI','DALAM PROSES','PERLU BANTUAN')),
  catatan text, anggaran_siap date, pengguna_id uuid references pengguna(id),
  saluran text not null default 'whatsapp', id_mesej_luar text unique, masa timestamptz not null default now()
);

-- ---------- Bimbingan & Intervensi ----------
create table intervensi (
  id uuid primary key default gen_random_uuid(), sekolah_id uuid not null references sekolah(id),
  tugasan_id uuid references tugasan(id), isu text not null, bukti text, cadangan_ai text, andaian jsonb,
  objektif text, tindakan text, pegawai_id uuid references pengguna(id),
  tarikh_pelaksanaan date, tarikh_susulan date, sasaran text,
  status text not null default 'Menunggu Kelulusan PGB' check (status in ('Menunggu Kelulusan PGB','Sedang Dilaksanakan','Ditolak','Selesai')),
  sumber text, diluluskan_oleh uuid references pengguna(id), tarikh_lulus date,
  snapshot_sebelum jsonb, snapshot_selepas jsonb, penilaian_ai text, penilaian text,
  dicipta timestamptz not null default now()
);
create table sesi_bimbingan (
  id uuid primary key default gen_random_uuid(), sekolah_id uuid not null references sekolah(id),
  intervensi_id uuid references intervensi(id), tugasan_id uuid references tugasan(id),
  perkara text not null, objektif text, tarikh date,
  status text not null default 'Permohonan Baharu' check (status in ('Permohonan Baharu','Dijadualkan','Selesai')),
  hasil text, dimohon_oleh uuid references pengguna(id), dicipta timestamptz not null default now()
);

-- ---------- Agen, audit & sokongan ----------
create table aktiviti_agen (
  id uuid primary key default gen_random_uuid(), sekolah_id uuid not null references sekolah(id),
  agen text not null check (agen in ('PANTAU AI','URUS AI','STRATEGI AI','Sistem')),
  alat text not null, masa timestamptz not null default now(), sebab text not null,
  data_digunakan text, keputusan text, status_kelulusan text not null default 'Tidak Perlu', ralat text
);
create table log_audit (
  id bigint generated always as identity primary key, sekolah_id uuid references sekolah(id),
  pengguna_id uuid, nama text, peranan text, tindakan text not null, butiran text, masa timestamptz not null default now()
);
create table notifikasi (
  id uuid primary key default gen_random_uuid(), sekolah_id uuid not null references sekolah(id),
  peranan text, pengguna_id uuid references pengguna(id), tajuk text not null, mesej text, sumber text,
  pautan text, dibaca boolean not null default false, dicipta timestamptz not null default now()
);
create table isu (
  id uuid primary key default gen_random_uuid(), sekolah_id uuid not null references sekolah(id),
  jenis text, aktiviti_id uuid references aktiviti_pss(id), tugasan_id uuid references tugasan(id),
  tajuk text, butiran jsonb, status text not null default 'Terbuka', dicipta_oleh text, dicipta timestamptz not null default now()
);
create table laporan (
  id uuid primary key default gen_random_uuid(), sekolah_id uuid not null references sekolah(id),
  jenis text not null, tajuk text not null, tarikh_jana timestamptz not null, ringkasan jsonb,
  disahkan_oleh uuid references pengguna(id), tarikh_sah timestamptz
);
create table tetapan (
  sekolah_id uuid primary key references sekolah(id),
  mod text not null default 'demo' check (mod in ('demo','produksi')),
  wa_aktif boolean not null default false, emel_aktif boolean not null default false,
  wa_templat text default 'peringatan_tugasan_gpm', emel_pengirim text, had_harian int not null default 15,
  auto_pantau boolean not null default true, ambang jsonb not null default '{"cemerlang":85,"baik":70,"sederhana":50}'
);

-- =====================================================================
-- ROW LEVEL SECURITY — setiap sekolah hanya mengakses data sendiri
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['tugasan','kemajuan_tugasan','perancangan','aktiviti_pss','koleksi','pinjaman','program_nilam','eviden',
    'semakan_eviden','domain_kpi','indikator_kpi','skor_kpi','persetujuan_notifikasi','peringatan','respons_whatsapp','intervensi',
    'sesi_bimbingan','aktiviti_agen','notifikasi','isu','laporan','tetapan','log_audit']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy %I on %I for select using (sekolah_id = public.sekolah_saya())', t || '_baca', t);
  end loop;
end $$;
alter table sekolah enable row level security;
alter table pengguna enable row level security;
create policy sekolah_baca on sekolah for select using (id = public.sekolah_saya() or public.peranan_saya() = 'ADMIN');
create policy sekolah_admin on sekolah for all using (public.peranan_saya() = 'ADMIN') with check (public.peranan_saya() = 'ADMIN');
create policy pengguna_baca on pengguna for select using (sekolah_id = public.sekolah_saya() or public.peranan_saya() = 'ADMIN');
create policy pengguna_admin on pengguna for all using (public.peranan_saya() = 'ADMIN') with check (public.peranan_saya() = 'ADMIN');

-- Tulis: mengikut peranan
create policy tugasan_pgb on tugasan for all using (sekolah_id = sekolah_saya() and peranan_saya() = 'PGB') with check (sekolah_id = sekolah_saya());
create policy tugasan_gpm_kemaskini on tugasan for update using (sekolah_id = sekolah_saya() and pegawai_id = auth.uid())
  with check (status in ('Sedang Dilaksanakan','Menunggu Pengesahan')); -- GPM tidak boleh mengesahkan sendiri
create policy kemajuan_tulis on kemajuan_tugasan for insert with check (sekolah_id = sekolah_saya() and oleh = auth.uid());
create policy eviden_muatnaik on eviden for insert with check (sekolah_id = sekolah_saya() and pemilik_id = auth.uid());
create policy eviden_pemilik on eviden for update using (sekolah_id = sekolah_saya() and (pemilik_id = auth.uid() or peranan_saya() = 'PGB'));
create policy semakan_pgb on semakan_eviden for insert with check (sekolah_id = sekolah_saya() and peranan_saya() = 'PGB');
create policy intervensi_pgb on intervensi for update using (sekolah_id = sekolah_saya() and peranan_saya() = 'PGB');
create policy sesi_tulis on sesi_bimbingan for all using (sekolah_id = sekolah_saya()) with check (sekolah_id = sekolah_saya());
create policy pss_gpm on aktiviti_pss for all using (sekolah_id = sekolah_saya() and peranan_saya() in ('GPM','PGB')) with check (sekolah_id = sekolah_saya());
create policy koleksi_gpm on koleksi for all using (sekolah_id = sekolah_saya() and peranan_saya() = 'GPM') with check (sekolah_id = sekolah_saya());
create policy pinjaman_gpm on pinjaman for all using (sekolah_id = sekolah_saya() and peranan_saya() = 'GPM') with check (sekolah_id = sekolah_saya());
create policy nilam_gpm on program_nilam for all using (sekolah_id = sekolah_saya() and peranan_saya() = 'GPM') with check (sekolah_id = sekolah_saya());
create policy takwim_tulis on perancangan for all using (sekolah_id = sekolah_saya() and peranan_saya() in ('GPM','PGB')) with check (sekolah_id = sekolah_saya());
create policy kpi_pgb on domain_kpi for all using (sekolah_id = sekolah_saya() and peranan_saya() = 'PGB') with check (sekolah_id = sekolah_saya());
create policy indikator_isi on indikator_kpi for update using (sekolah_id = sekolah_saya() and peranan_saya() in ('GPM','PGB'));
create policy skor_pgb on skor_kpi for all using (sekolah_id = sekolah_saya() and peranan_saya() = 'PGB') with check (sekolah_id = sekolah_saya());
create policy persetujuan_sendiri on persetujuan_notifikasi for all using (pengguna_id = auth.uid()) with check (pengguna_id = auth.uid() and sekolah_id = sekolah_saya());
create policy laporan_pgb on laporan for insert with check (sekolah_id = sekolah_saya() and peranan_saya() = 'PGB');
create policy notif_sendiri on notifikasi for update using (sekolah_id = sekolah_saya() and (pengguna_id = auth.uid() or peranan = peranan_saya()));
create policy tetapan_admin on tetapan for update using (sekolah_id = sekolah_saya() and peranan_saya() = 'ADMIN');
-- peringatan, respons_whatsapp, aktiviti_agen & log_audit ditulis oleh Edge Functions (service role) sahaja.

-- Storan fail eviden (bucket peribadi)
insert into storage.buckets (id, name, public, file_size_limit) values ('eviden', 'eviden', false, 5242880) on conflict do nothing;
create policy eviden_storan_baca on storage.objects for select using (bucket_id = 'eviden' and (storage.foldername(name))[1] = public.sekolah_saya()::text);
create policy eviden_storan_tulis on storage.objects for insert with check (bucket_id = 'eviden' and (storage.foldername(name))[1] = public.sekolah_saya()::text);

-- =====================================================================
-- Penjadual harian PANTAU AI (pg_cron + pg_net) — 7:00 pagi waktu Malaysia (23:00 UTC)
-- Gantikan <PROJECT_REF> dan simpan kunci service role dalam Vault sebagai 'service_role_key'.
-- =====================================================================
-- create extension if not exists pg_cron; create extension if not exists pg_net;
-- select cron.schedule('pantau-harian', '0 23 * * *', $$
--   select net.http_post(
--     url := 'https://<PROJECT_REF>.supabase.co/functions/v1/pantau-harian',
--     headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key'), 'Content-Type', 'application/json'),
--     body := '{}'::jsonb);
-- $$);
