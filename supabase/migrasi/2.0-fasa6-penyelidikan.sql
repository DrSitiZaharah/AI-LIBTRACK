-- AI-LIBTRACK 2.0 — Fasa 6: Modul Penyelidikan (ujian pra/pasca, peserta tanpa nama, log eksport)
-- Migrasi TAMBAHAN sahaja (tiada data dipadam). Rollback: supabase/migrasi/2.0-fasa6-rollback.sql
-- Prinsip: keizinan ibu bapa (digital atau borang bertulis) + persetujuan murid; data mentah hanya untuk PGB/GPM;
-- eksport tanpa nama melalui Edge Function `penyelidikan` sahaja dan setiap eksport dilog.
-- =====================================================================

create table if not exists public.instrumen_kajian (
  id uuid primary key default gen_random_uuid(),
  sekolah_id text,                                   -- null = instrumen umum sistem
  kod text not null,
  nama text not null,
  versi text not null default '1.0',
  skala jsonb not null,                              -- [{"nilai":1,"label":"..."}]
  item jsonb not null,                               -- [{"kod":"A1","teks":"...","dimensi":"Autonomi","terbalik":false}]
  nota text,
  dicipta timestamptz not null default now(),
  unique (kod, versi)
);

create table if not exists public.kajian (
  id uuid primary key default gen_random_uuid(),
  sekolah_id text not null,
  tajuk text not null check (length(tajuk) <= 200),
  objektif text check (length(objektif) <= 2000),
  reka_bentuk text not null check (reka_bentuk in ('pra_pasca_satu_kumpulan','kuasi_eksperimen')),
  instrumen_id uuid not null references public.instrumen_kajian(id),
  status text not null default 'Draf' check (status in ('Draf','Pra dibuka','Intervensi','Pasca dibuka','Selesai')),
  kelulusan_etika text check (length(kelulusan_etika) <= 300),
  tarikh_mula date,
  tarikh_tamat date,
  dicipta_oleh text,
  demo boolean not null default false,
  dicipta timestamptz not null default now()
);

create table if not exists public.kajian_kelas (
  kajian_id uuid not null references public.kajian(id) on delete cascade,
  kelas_id uuid not null references public.kelas(id) on delete cascade,
  kumpulan text not null default 'rawatan' check (kumpulan in ('rawatan','perbandingan')),
  primary key (kajian_id, kelas_id)
);

create table if not exists public.peserta_kajian (
  kajian_id uuid not null references public.kajian(id) on delete cascade,
  murid_id uuid not null references public.murid(id) on delete cascade,
  kod_peserta text not null,
  keizinan_kertas boolean not null default false,    -- borang keizinan bertulis ibu bapa diterima sekolah
  keizinan_direkod_oleh text,
  persetujuan_murid boolean,                         -- null = belum ditanya; false = murid menolak
  ditarik_balik boolean not null default false,
  dicipta timestamptz not null default now(),
  primary key (kajian_id, murid_id),
  unique (kajian_id, kod_peserta)
);

create table if not exists public.respons_kajian (
  id uuid primary key default gen_random_uuid(),
  kajian_id uuid not null references public.kajian(id) on delete cascade,
  murid_id uuid not null references public.murid(id) on delete cascade,
  fasa text not null check (fasa in ('pra','pasca')),
  jawapan jsonb not null,
  demo boolean not null default false,
  dicipta timestamptz not null default now(),
  unique (kajian_id, murid_id, fasa)
);

create table if not exists public.log_eksport (
  id uuid primary key default gen_random_uuid(),
  sekolah_id text not null,
  kajian_id uuid references public.kajian(id) on delete set null,
  oleh_auth uuid,
  peranan text,
  format text,
  bil_baris int,
  medan text[],
  tujuan text check (length(tujuan) <= 300),
  dicipta timestamptz not null default now()
);
create index if not exists respons_kajian_idx on public.respons_kajian (kajian_id, fasa);
create index if not exists log_eksport_idx on public.log_eksport (sekolah_id, dicipta desc);

-- Instrumen asal (ditulis khusus untuk prototaip; BELUM divalidasi — perlu kajian rintis & kebolehpercayaan sebelum digunakan)
insert into public.instrumen_kajian (sekolah_id, kod, nama, versi, skala, item, nota) values (null, 'SMM-AL', 'Soal Selidik Motivasi Membaca AI-LIBTRACK', '1.0',
 '[{"nilai":1,"label":"Tidak setuju langsung"},{"nilai":2,"label":"Kurang setuju"},{"nilai":3,"label":"Setuju"},{"nilai":4,"label":"Sangat setuju"}]',
 '[{"kod":"AU1","teks":"Saya suka memilih sendiri buku yang saya mahu baca.","dimensi":"Autonomi","terbalik":false},
   {"kod":"AU2","teks":"Saya membaca kerana saya mahu, bukan kerana disuruh.","dimensi":"Autonomi","terbalik":false},
   {"kod":"AU3","teks":"Saya membaca hanya apabila cikgu atau ibu bapa menyuruh.","dimensi":"Autonomi","terbalik":true},
   {"kod":"KO1","teks":"Saya faham cerita yang saya baca.","dimensi":"Kompetensi","terbalik":false},
   {"kod":"KO2","teks":"Saya boleh menghabiskan sebuah buku.","dimensi":"Kompetensi","terbalik":false},
   {"kod":"KO3","teks":"Saya rasa buku terlalu susah untuk saya.","dimensi":"Kompetensi","terbalik":true},
   {"kod":"KE1","teks":"Saya suka bercerita tentang buku kepada kawan atau keluarga.","dimensi":"Keterhubungan","terbalik":false},
   {"kod":"KE2","teks":"Keluarga saya menyokong saya membaca.","dimensi":"Keterhubungan","terbalik":false},
   {"kod":"KE3","teks":"Saya suka membaca bersama orang lain.","dimensi":"Keterhubungan","terbalik":false},
   {"kod":"EF1","teks":"Saya yakin saya boleh menjadi pembaca yang baik.","dimensi":"Efikasi Kendiri","terbalik":false},
   {"kod":"EF2","teks":"Jika buku itu susah, saya akan terus mencuba.","dimensi":"Efikasi Kendiri","terbalik":false},
   {"kod":"EF3","teks":"Saya boleh mencapai matlamat membaca saya.","dimensi":"Efikasi Kendiri","terbalik":false}]',
 'Dimensi berasaskan Teori Penentuan Kendiri (Ryan & Deci, 2000) dan Teori Kognitif Sosial (Bandura, 2001). Item ditulis khusus untuk prototaip dan BELUM divalidasi. Item bertanda terbalik diskor semula (5 - nilai).')
on conflict (kod, versi) do nothing;

-- RLS ----------------------------------------------------------------
alter table public.instrumen_kajian enable row level security;
alter table public.kajian enable row level security;
alter table public.kajian_kelas enable row level security;
alter table public.peserta_kajian enable row level security;
alter table public.respons_kajian enable row level security;
alter table public.log_eksport enable row level security;

do $$ declare t text; p record; begin
  foreach t in array array['instrumen_kajian','kajian','kajian_kelas','peserta_kajian','respons_kajian','log_eksport'] loop
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;
  end loop;
end $$;

create or replace function public.penyelidik() returns boolean language sql stable security definer set search_path = public
  as $f$ select coalesce(public.awan_peranan() in ('PGB','GPM'), false) $f$;

create policy ik_baca on public.instrumen_kajian for select to authenticated using (sekolah_id is null or sekolah_id = public.awan_sekolah());
-- kajian: diurus PGB/GPM; guru kelas terlibat boleh melihat (status sahaja)
create policy kj_baca on public.kajian for select to authenticated using (
  sekolah_id = public.awan_sekolah() and (public.penyelidik()
    or exists (select 1 from public.kajian_kelas kk where kk.kajian_id = kajian.id and kk.kelas_id in (select public.kelas_guru_saya()))));
create policy kj_tambah on public.kajian for insert to authenticated with check (sekolah_id = public.awan_sekolah() and public.penyelidik());
create policy kj_ubah on public.kajian for update to authenticated using (sekolah_id = public.awan_sekolah() and public.penyelidik()) with check (sekolah_id = public.awan_sekolah());
create policy kk_baca on public.kajian_kelas for select to authenticated using (
  exists (select 1 from public.kajian k where k.id = kajian_id and k.sekolah_id = public.awan_sekolah() and public.penyelidik()) or kelas_id in (select public.kelas_guru_saya()));
create policy kk_tulis on public.kajian_kelas for all to authenticated
  using (exists (select 1 from public.kajian k where k.id = kajian_id and k.sekolah_id = public.awan_sekolah() and public.penyelidik()))
  with check (exists (select 1 from public.kajian k where k.id = kajian_id and k.sekolah_id = public.awan_sekolah() and public.penyelidik())
    and exists (select 1 from public.kelas c where c.id = kelas_id and c.sekolah_id = public.awan_sekolah()));
-- peserta, respons, log: PGB/GPM sahaja (penulisan melalui Edge Function); murid melihat respons sendiri
create policy pk_baca on public.peserta_kajian for select to authenticated using (
  public.penyelidik() and exists (select 1 from public.kajian k where k.id = kajian_id and k.sekolah_id = public.awan_sekolah()));
create policy rk_baca on public.respons_kajian for select to authenticated using (
  murid_id = public.saya_murid()
  or (public.penyelidik() and exists (select 1 from public.kajian k where k.id = kajian_id and k.sekolah_id = public.awan_sekolah())));
create policy le_baca on public.log_eksport for select to authenticated using (sekolah_id = public.awan_sekolah() and public.penyelidik());

revoke all on public.instrumen_kajian, public.kajian, public.kajian_kelas, public.peserta_kajian, public.respons_kajian, public.log_eksport from anon;
grant select on public.instrumen_kajian, public.peserta_kajian, public.respons_kajian, public.log_eksport to authenticated;
grant select, insert, update on public.kajian to authenticated;
grant select, insert, update, delete on public.kajian_kelas to authenticated;

select 'Migrasi Fasa 6 selesai' as hasil;
