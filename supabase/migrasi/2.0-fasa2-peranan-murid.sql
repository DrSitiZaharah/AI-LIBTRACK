-- =====================================================================
-- AI-LIBTRACK 2.0 — Fasa 2: peranan GURU / MURID / IBUBAPA + jadual ekosistem bacaan
-- Migrasi TAMBAHAN: tiada data sedia ada dipadam atau dipindah.
-- Rollback: supabase/migrasi/2.0-fasa2-rollback.sql
-- Selamat dijalankan berulang kali.
-- =====================================================================

-- 1. Peranan baharu dalam profil
alter table public.profil drop constraint if exists profil_peranan_check;
alter table public.profil add constraint profil_peranan_check
  check (peranan in ('PGB','GPM','ADMIN','GURU','MURID','IBUBAPA'));

-- 2. Fungsi bantuan peranan
create or replace function public.awan_staf() returns boolean language sql stable security definer set search_path = public
  as $f$ select coalesce(public.awan_peranan() in ('PGB','GPM','ADMIN'), false) $f$;

-- 3. Jadual pengurusan sedia ada (rekod): HANYA staf (PGB/GPM/ADMIN) boleh membaca/menulis data sekolah.
--    GURU/MURID/IBUBAPA hanya boleh membaca profil sekolah dan (GURU) rekod pengguna sendiri.
create or replace function public.awan_boleh_tulis(j text, s text, d jsonb) returns boolean language sql stable security definer set search_path = public as $f$
  select case
    when public.awan_sekolah() is null then false
    when not public.awan_staf() then false
    when j = 'peranan_pengguna' then false
    when j = 'sekolah' then public.awan_peranan() = 'ADMIN'
    when j = 'pengguna' then public.awan_peranan() = 'ADMIN'
      or (d->>'id' = public.awan_pengguna() and d->>'peranan' = public.awan_peranan() and s = public.awan_sekolah())
    when j in ('tetapan','domain_kpi') and public.awan_peranan() = 'ADMIN' then true
    else coalesce(s = public.awan_sekolah(), false)
  end
$f$;

drop policy if exists rekod_baca on public.rekod;
create policy rekod_baca on public.rekod for select to authenticated using (
  (public.awan_staf() and (
      sekolah_id = public.awan_sekolah()
      or (sekolah_id is null and jadual = 'peranan_pengguna')
      or jadual = 'sekolah'
      or (jadual = 'pengguna' and public.awan_peranan() = 'ADMIN')))
  or (jadual = 'sekolah' and id = public.awan_sekolah())
  or (jadual = 'pengguna' and id = public.awan_pengguna()));

-- 4. Jadual ekosistem bacaan
create table if not exists public.kelas (
  id uuid primary key default gen_random_uuid(),
  sekolah_id text not null,
  nama text not null check (length(nama) between 1 and 60),
  tahap text not null,                    -- cth. 'Tahun 4', 'Tingkatan 2'
  kod_kelas text not null unique check (kod_kelas ~ '^[A-Z0-9]{4,12}$'),
  sesi text not null default to_char(now(), 'YYYY'),
  demo boolean not null default false,
  dicipta timestamptz not null default now()
);
create table if not exists public.murid (
  id uuid primary key default gen_random_uuid(),
  sekolah_id text not null,
  kelas_id uuid not null references public.kelas(id) on delete restrict,
  no_murid int not null check (no_murid between 1 and 99),
  nama_paparan text not null check (length(nama_paparan) between 1 and 80),
  tahun_lahir int check (tahun_lahir between 2000 and 2030),
  minat text[] not null default '{}',
  tahap_bacaan text,
  auth_id uuid unique references auth.users(id) on delete set null,
  aktif boolean not null default true,
  demo boolean not null default false,
  dicipta timestamptz not null default now(),
  unique (kelas_id, no_murid)
);
create table if not exists public.guru_kelas (
  guru_id text not null,                 -- id pengguna (rekod 'pengguna')
  kelas_id uuid not null references public.kelas(id) on delete cascade,
  sekolah_id text not null,
  primary key (guru_id, kelas_id)
);
create table if not exists public.penjaga_murid (
  id uuid primary key default gen_random_uuid(),
  sekolah_id text not null,
  penjaga_auth uuid not null references auth.users(id) on delete cascade,
  nama_penjaga text not null,
  murid_id uuid not null references public.murid(id) on delete cascade,
  hubungan text not null default 'Penjaga',
  status text not null default 'Menunggu' check (status in ('Menunggu','Disahkan','Ditolak')),
  disahkan_oleh text,
  disahkan_pada timestamptz,
  demo boolean not null default false,
  dicipta timestamptz not null default now(),
  unique (penjaga_auth, murid_id)
);
create table if not exists public.jemputan_penjaga (
  kod text primary key check (kod ~ '^[A-Z0-9]{8}$'),
  sekolah_id text not null,
  murid_id uuid not null references public.murid(id) on delete cascade,
  dicipta_oleh text not null,
  tamat timestamptz not null default now() + interval '14 days',
  digunakan_pada timestamptz,
  dicipta timestamptz not null default now()
);
create table if not exists public.keizinan (
  id uuid primary key default gen_random_uuid(),
  sekolah_id text not null,
  murid_id uuid not null references public.murid(id) on delete cascade,
  penjaga_auth uuid not null references auth.users(id) on delete cascade,
  jenis text not null check (jenis in ('data_bacaan','ai','notifikasi','penyelidikan')),
  setuju boolean not null,
  versi text not null default '1.0',
  tarikh timestamptz not null default now(),
  unique (murid_id, penjaga_auth, jenis)
);
create table if not exists public.buku (
  id uuid primary key default gen_random_uuid(),
  sekolah_id text,                       -- null = katalog umum
  tajuk text not null,
  pengarang text,
  bahasa text not null default 'Melayu',
  genre text,
  tahap text,                            -- 'Mula', 'Asas', 'Sederhana', 'Mahir'
  umur_min int, umur_max int,
  ringkasan text,                        -- ringkasan asli/berlesen sahaja
  demo boolean not null default false,
  dicipta timestamptz not null default now()
);
create table if not exists public.rekod_bacaan (
  id uuid primary key default gen_random_uuid(),
  sekolah_id text not null,
  murid_id uuid not null references public.murid(id) on delete cascade,
  buku_id uuid references public.buku(id) on delete set null,
  tajuk_bebas text,
  tarikh date not null default current_date,
  minit int check (minit between 0 and 600),
  halaman int check (halaman between 0 and 2000),
  selesai boolean not null default false,
  refleksi text check (length(refleksi) <= 500),
  perasaan smallint check (perasaan between 1 and 5),
  direkod_oleh text not null default 'murid',
  demo boolean not null default false,
  dicipta timestamptz not null default now()
);
create table if not exists public.matlamat_bacaan (
  id uuid primary key default gen_random_uuid(),
  sekolah_id text not null,
  murid_id uuid not null references public.murid(id) on delete cascade,
  jenis text not null check (jenis in ('buku','minit','hari')),
  sasaran int not null check (sasaran between 1 and 10000),
  mula date not null default current_date,
  tamat date not null,
  status text not null default 'Aktif' check (status in ('Aktif','Tercapai','Tamat')),
  ditetapkan_oleh text not null default 'murid',
  demo boolean not null default false,
  dicipta timestamptz not null default now()
);
create index if not exists murid_kelas_idx on public.murid (kelas_id);
create index if not exists bacaan_murid_idx on public.rekod_bacaan (murid_id, tarikh desc);
create index if not exists bacaan_sekolah_idx on public.rekod_bacaan (sekolah_id, tarikh desc);
create index if not exists matlamat_murid_idx on public.matlamat_bacaan (murid_id);
create index if not exists penjaga_auth_idx on public.penjaga_murid (penjaga_auth);

-- 5. Fungsi akses berasaskan hubungan
create or replace function public.saya_murid() returns uuid language sql stable security definer set search_path = public
  as $f$ select id from public.murid where auth_id = auth.uid() and aktif $f$;
create or replace function public.kelas_guru_saya() returns setof uuid language sql stable security definer set search_path = public
  as $f$ select kelas_id from public.guru_kelas where guru_id = public.awan_pengguna() and public.awan_peranan() = 'GURU' $f$;
create or replace function public.anak_saya() returns setof uuid language sql stable security definer set search_path = public
  as $f$ select murid_id from public.penjaga_murid where penjaga_auth = auth.uid() and status = 'Disahkan' $f$;
-- Boleh melihat data bacaan murid? (ADMIN tidak — ADMIN hanya mengurus akaun)
create or replace function public.boleh_lihat_murid(m uuid) returns boolean language sql stable security definer set search_path = public as $f$
  select exists (select 1 from public.murid x where x.id = m and (
       (public.awan_peranan() in ('PGB','GPM') and x.sekolah_id = public.awan_sekolah())
    or (x.kelas_id in (select public.kelas_guru_saya()))
    or (x.id = public.saya_murid())
    or (x.id in (select public.anak_saya()))))
$f$;
-- Boleh mengurus akaun/rekod murid? (staf sekolah atau guru kelas)
create or replace function public.boleh_urus_murid(m uuid) returns boolean language sql stable security definer set search_path = public as $f$
  select exists (select 1 from public.murid x where x.id = m and (
       (public.awan_staf() and x.sekolah_id = public.awan_sekolah())
    or (x.kelas_id in (select public.kelas_guru_saya()))))
$f$;

-- 6. Row Level Security
alter table public.kelas enable row level security;
alter table public.murid enable row level security;
alter table public.guru_kelas enable row level security;
alter table public.penjaga_murid enable row level security;
alter table public.jemputan_penjaga enable row level security;
alter table public.keizinan enable row level security;
alter table public.buku enable row level security;
alter table public.rekod_bacaan enable row level security;
alter table public.matlamat_bacaan enable row level security;

do $$ declare t text; p record; begin
  foreach t in array array['kelas','murid','guru_kelas','penjaga_murid','jemputan_penjaga','keizinan','buku','rekod_bacaan','matlamat_bacaan'] loop
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;
  end loop;
end $$;

-- kelas
create policy kelas_baca on public.kelas for select to authenticated using (
  (public.awan_staf() and sekolah_id = public.awan_sekolah())
  or id in (select public.kelas_guru_saya())
  or id = (select kelas_id from public.murid where id = public.saya_murid())
  or id in (select kelas_id from public.murid where id in (select public.anak_saya())));
create policy kelas_tulis on public.kelas for all to authenticated
  using (public.awan_staf() and sekolah_id = public.awan_sekolah())
  with check (public.awan_staf() and sekolah_id = public.awan_sekolah());

-- murid (cipta akaun melalui Edge Function urus-akaun; kemas kini oleh staf/guru kelas)
create policy murid_baca on public.murid for select to authenticated using (
  public.boleh_lihat_murid(id) or (public.awan_peranan() = 'ADMIN' and sekolah_id = public.awan_sekolah()));
create policy murid_ubah on public.murid for update to authenticated
  using (public.boleh_urus_murid(id)) with check (sekolah_id = public.awan_sekolah());

-- guru_kelas
create policy gk_baca on public.guru_kelas for select to authenticated using (
  (public.awan_staf() and sekolah_id = public.awan_sekolah()) or guru_id = public.awan_pengguna());
create policy gk_tulis on public.guru_kelas for all to authenticated
  using (public.awan_staf() and sekolah_id = public.awan_sekolah())
  with check (public.awan_staf() and sekolah_id = public.awan_sekolah());

-- penjaga_murid (pendaftaran melalui Edge Function; pengesahan oleh guru kelas / staf)
create policy pm_baca on public.penjaga_murid for select to authenticated using (
  penjaga_auth = auth.uid() or public.boleh_urus_murid(murid_id));
create policy pm_sahkan on public.penjaga_murid for update to authenticated
  using (public.boleh_urus_murid(murid_id)) with check (public.boleh_urus_murid(murid_id));

-- jemputan_penjaga (guru kelas / staf sahaja; ibu bapa menebus kod melalui Edge Function)
create policy jp_baca on public.jemputan_penjaga for select to authenticated using (public.boleh_urus_murid(murid_id));
create policy jp_padam on public.jemputan_penjaga for delete to authenticated using (public.boleh_urus_murid(murid_id));

-- keizinan
create policy kz_baca on public.keizinan for select to authenticated using (
  penjaga_auth = auth.uid() or public.boleh_urus_murid(murid_id));
create policy kz_tulis on public.keizinan for insert to authenticated with check (
  penjaga_auth = auth.uid() and exists (select 1 from public.penjaga_murid p where p.penjaga_auth = auth.uid() and p.murid_id = keizinan.murid_id and p.status <> 'Ditolak'));
create policy kz_ubah on public.keizinan for update to authenticated
  using (penjaga_auth = auth.uid()) with check (penjaga_auth = auth.uid());

-- buku
create policy buku_baca on public.buku for select to authenticated using (sekolah_id is null or sekolah_id = public.awan_sekolah());
create policy buku_tulis on public.buku for all to authenticated
  using (public.awan_peranan() in ('GPM','ADMIN') and sekolah_id = public.awan_sekolah())
  with check (public.awan_peranan() in ('GPM','ADMIN') and sekolah_id = public.awan_sekolah());

-- rekod_bacaan & matlamat_bacaan
create policy rb_baca on public.rekod_bacaan for select to authenticated using (public.boleh_lihat_murid(murid_id));
create policy rb_tambah on public.rekod_bacaan for insert to authenticated with check (
  sekolah_id = public.awan_sekolah() and (murid_id = public.saya_murid() or (public.boleh_urus_murid(murid_id) and public.awan_peranan() <> 'ADMIN')));
create policy rb_ubah on public.rekod_bacaan for update to authenticated
  using (murid_id = public.saya_murid() or (public.boleh_urus_murid(murid_id) and public.awan_peranan() <> 'ADMIN'))
  with check (sekolah_id = public.awan_sekolah());
create policy rb_padam on public.rekod_bacaan for delete to authenticated
  using (murid_id = public.saya_murid() or (public.boleh_urus_murid(murid_id) and public.awan_peranan() <> 'ADMIN'));

create policy mb_baca on public.matlamat_bacaan for select to authenticated using (public.boleh_lihat_murid(murid_id));
create policy mb_tambah on public.matlamat_bacaan for insert to authenticated with check (
  sekolah_id = public.awan_sekolah() and (murid_id = public.saya_murid() or (public.boleh_urus_murid(murid_id) and public.awan_peranan() <> 'ADMIN')));
create policy mb_ubah on public.matlamat_bacaan for update to authenticated
  using (murid_id = public.saya_murid() or (public.boleh_urus_murid(murid_id) and public.awan_peranan() <> 'ADMIN'))
  with check (sekolah_id = public.awan_sekolah());
create policy mb_padam on public.matlamat_bacaan for delete to authenticated
  using (murid_id = public.saya_murid() or (public.boleh_urus_murid(murid_id) and public.awan_peranan() <> 'ADMIN'));

revoke all on public.kelas, public.murid, public.guru_kelas, public.penjaga_murid, public.jemputan_penjaga,
  public.keizinan, public.buku, public.rekod_bacaan, public.matlamat_bacaan from anon;
grant select, insert, update, delete on public.kelas, public.murid, public.guru_kelas, public.penjaga_murid, public.jemputan_penjaga,
  public.keizinan, public.buku, public.rekod_bacaan, public.matlamat_bacaan to authenticated;

select 'Migrasi Fasa 2 selesai' as hasil;
