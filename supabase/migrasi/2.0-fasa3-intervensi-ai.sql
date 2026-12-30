-- =====================================================================
-- AI-LIBTRACK 2.0 — Fasa 3: saringan bacaan, kuiz kefahaman, intervensi, log cadangan AI, notis
-- Migrasi TAMBAHAN (tiada data dipadam). Rollback: supabase/migrasi/2.0-fasa3-rollback.sql
-- Bergantung pada Fasa 2 (murid, fungsi boleh_lihat_murid / boleh_urus_murid / saya_murid / anak_saya).
-- =====================================================================

create table if not exists public.saringan_bacaan (
  id uuid primary key default gen_random_uuid(),
  sekolah_id text not null,
  murid_id uuid not null references public.murid(id) on delete cascade,
  jenis text not null check (jenis in ('awal','semula')),
  minat text[] not null default '{}',
  kekerapan_seminggu int check (kekerapan_seminggu between 0 and 14),
  minat_membaca smallint check (minat_membaca between 1 and 5),
  keyakinan smallint check (keyakinan between 1 and 5),
  catatan text check (length(catatan) <= 1000),
  dinilai_oleh text not null,
  demo boolean not null default false,
  tarikh timestamptz not null default now()
);
create table if not exists public.kuiz (
  id uuid primary key default gen_random_uuid(),
  sekolah_id text not null,
  murid_id uuid not null references public.murid(id) on delete cascade,
  buku_id uuid references public.buku(id) on delete set null,
  sumber text not null check (sumber in ('ringkasan_buku','ringkasan_murid')),
  teks_sumber text check (length(teks_sumber) <= 2000),
  soalan jsonb not null,                -- [{s, pilihan[]}] TANPA jawapan
  bil_soalan int not null,
  jawapan_murid jsonb,
  skor int,
  status text not null default 'Belum dijawab' check (status in ('Belum dijawab','Dijawab')),
  model text,
  semakan_guru text check (length(semakan_guru) <= 1000),
  disemak_oleh text,
  demo boolean not null default false,
  dicipta timestamptz not null default now(),
  dijawab_pada timestamptz
);
-- Kunci jawapan diasingkan supaya murid tidak boleh membacanya melalui API sebelum menjawab.
create table if not exists public.kunci_kuiz (
  kuiz_id uuid primary key references public.kuiz(id) on delete cascade,
  jawapan jsonb not null,               -- [indeks pilihan betul]
  penjelasan jsonb
);
create table if not exists public.intervensi_bacaan (
  id uuid primary key default gen_random_uuid(),
  sekolah_id text not null,
  murid_id uuid not null references public.murid(id) on delete cascade,
  keperluan text not null check (length(keperluan) <= 500),
  tindakan text not null check (length(tindakan) <= 1000),
  sumber text not null default 'Guru',
  status text not null default 'Dicadangkan' check (status in ('Dicadangkan','Diluluskan','Dilaksanakan','Selesai','Dibatalkan')),
  dicadang_oleh text not null,
  diluluskan_oleh text,
  diluluskan_pada timestamptz,
  tarikh_semakan date,
  hasil text check (length(hasil) <= 1000),
  demo boolean not null default false,
  dicipta timestamptz not null default now()
);
create table if not exists public.cadangan_ai (
  id uuid primary key default gen_random_uuid(),
  sekolah_id text not null,
  murid_id uuid references public.murid(id) on delete cascade,
  komponen text not null,               -- RECOMMEND AI, MOTIVATE AI, QUIZ AI, ...
  pengguna_auth uuid,
  ringkasan_input text,
  output jsonb not null,
  model text,
  status text not null default 'Baharu' check (status in ('Baharu','Diterima','Ditolak','Dilaporkan','Diperbetulkan')),
  laporan text check (length(laporan) <= 1000),
  dicipta timestamptz not null default now()
);
create table if not exists public.notis (
  id uuid primary key default gen_random_uuid(),
  sekolah_id text not null,
  murid_id uuid not null references public.murid(id) on delete cascade,
  untuk text not null check (untuk in ('MURID','IBUBAPA','GURU')),
  tajuk text not null check (length(tajuk) <= 150),
  mesej text not null check (length(mesej) <= 2000),
  dihantar_oleh text not null,
  dibaca boolean not null default false,
  demo boolean not null default false,
  dicipta timestamptz not null default now()
);
create index if not exists saringan_murid_idx on public.saringan_bacaan (murid_id, tarikh desc);
create index if not exists kuiz_murid_idx on public.kuiz (murid_id, dicipta desc);
create index if not exists intervensi_murid_idx on public.intervensi_bacaan (murid_id, dicipta desc);
create index if not exists cadangan_ai_idx on public.cadangan_ai (sekolah_id, dicipta desc);
create index if not exists cadangan_ai_pengguna_idx on public.cadangan_ai (pengguna_auth, dicipta desc);
create index if not exists notis_murid_idx on public.notis (murid_id, dicipta desc);

-- Guru kelas / PGB / GPM (bukan ADMIN) — membuat keputusan pendidikan
create or replace function public.pendidik_murid(m uuid) returns boolean language sql stable security definer set search_path = public
  as $f$ select public.boleh_urus_murid(m) and public.awan_peranan() <> 'ADMIN' $f$;

alter table public.saringan_bacaan enable row level security;
alter table public.kuiz enable row level security;
alter table public.kunci_kuiz enable row level security;
alter table public.intervensi_bacaan enable row level security;
alter table public.cadangan_ai enable row level security;
alter table public.notis enable row level security;

do $$ declare t text; p record; begin
  foreach t in array array['saringan_bacaan','kuiz','kunci_kuiz','intervensi_bacaan','cadangan_ai','notis'] loop
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;
  end loop;
end $$;

-- saringan: dilihat oleh yang boleh melihat murid; direkod oleh pendidik
create policy sr_baca on public.saringan_bacaan for select to authenticated using (public.boleh_lihat_murid(murid_id));
create policy sr_tulis on public.saringan_bacaan for insert to authenticated with check (sekolah_id = public.awan_sekolah() and public.pendidik_murid(murid_id));
create policy sr_ubah on public.saringan_bacaan for update to authenticated using (public.pendidik_murid(murid_id)) with check (public.pendidik_murid(murid_id));

-- kuiz: dicipta & diskor oleh Edge Function ai-bacaan; pendidik boleh menulis semakan
create policy kz_baca on public.kuiz for select to authenticated using (public.boleh_lihat_murid(murid_id));
create policy kz_semak on public.kuiz for update to authenticated using (public.pendidik_murid(murid_id)) with check (public.pendidik_murid(murid_id));
create policy kk_baca on public.kunci_kuiz for select to authenticated using (
  exists (select 1 from public.kuiz k where k.id = kuiz_id and public.pendidik_murid(k.murid_id)));

-- intervensi: dalaman pendidik (ibu bapa dimaklumkan melalui notis yang diluluskan guru)
create policy ib_baca on public.intervensi_bacaan for select to authenticated using (public.boleh_urus_murid(murid_id));
create policy ib_tambah on public.intervensi_bacaan for insert to authenticated with check (sekolah_id = public.awan_sekolah() and public.pendidik_murid(murid_id));
create policy ib_ubah on public.intervensi_bacaan for update to authenticated using (public.pendidik_murid(murid_id)) with check (public.pendidik_murid(murid_id));

-- cadangan_ai: pemilik permintaan, pendidik murid berkenaan, dan staf (semakan)
create policy ca_baca on public.cadangan_ai for select to authenticated using (
  pengguna_auth = auth.uid()
  or (murid_id is not null and public.boleh_urus_murid(murid_id))
  or (public.awan_peranan() in ('PGB','GPM') and sekolah_id = public.awan_sekolah()));
create policy ca_semak on public.cadangan_ai for update to authenticated using (
  (murid_id is not null and public.pendidik_murid(murid_id)) or (public.awan_peranan() in ('PGB','GPM') and sekolah_id = public.awan_sekolah()))
  with check (sekolah_id = public.awan_sekolah());

-- notis: penerima yang sah sahaja; dihantar oleh pendidik
create policy nt_baca on public.notis for select to authenticated using (
  (untuk = 'MURID' and murid_id = public.saya_murid())
  or (untuk = 'IBUBAPA' and murid_id in (select public.anak_saya()))
  or public.boleh_urus_murid(murid_id));
create policy nt_tambah on public.notis for insert to authenticated with check (sekolah_id = public.awan_sekolah() and public.pendidik_murid(murid_id));
create policy nt_dibaca on public.notis for update to authenticated using (
  (untuk = 'MURID' and murid_id = public.saya_murid())
  or (untuk = 'IBUBAPA' and murid_id in (select public.anak_saya()))
  or public.pendidik_murid(murid_id))
  with check (sekolah_id = public.awan_sekolah());

revoke all on public.saringan_bacaan, public.kuiz, public.kunci_kuiz, public.intervensi_bacaan, public.cadangan_ai, public.notis from anon;
grant select, insert, update on public.saringan_bacaan, public.kuiz, public.intervensi_bacaan, public.cadangan_ai, public.notis to authenticated;
grant select on public.kunci_kuiz to authenticated;

select 'Migrasi Fasa 3 selesai' as hasil;
