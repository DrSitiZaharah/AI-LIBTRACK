-- =====================================================================
-- AI-LIBTRACK 2.0 — ROLLBACK Fasa 2
-- Memulihkan keadaan sebelum migrasi 2.0-fasa2-peranan-murid.sql.
-- AMARAN: membuang SEMUA data ekosistem bacaan (kelas, murid, bacaan, penjaga).
-- Data pengurusan sedia ada (jadual rekod) TIDAK disentuh.
-- Akaun Supabase Auth murid/ibu bapa perlu dipadam berasingan (Dashboard → Authentication).
-- =====================================================================
begin;

drop table if exists public.matlamat_bacaan, public.rekod_bacaan, public.buku, public.keizinan,
  public.jemputan_penjaga, public.penjaga_murid, public.guru_kelas, public.murid, public.kelas cascade;
drop function if exists public.boleh_urus_murid(uuid), public.boleh_lihat_murid(uuid), public.anak_saya(),
  public.kelas_guru_saya(), public.saya_murid();

-- Polisi & fungsi asal (sama seperti supabase/awan.sql)
create or replace function public.awan_boleh_tulis(j text, s text, d jsonb) returns boolean language sql stable security definer set search_path = public as $f$
  select case
    when public.awan_sekolah() is null then false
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
  sekolah_id = public.awan_sekolah()
  or (sekolah_id is null and jadual = 'peranan_pengguna')
  or jadual = 'sekolah'
  or (jadual = 'pengguna' and public.awan_peranan() = 'ADMIN'));
drop function if exists public.awan_staf();

delete from public.profil where peranan in ('GURU','MURID','IBUBAPA');
alter table public.profil drop constraint if exists profil_peranan_check;
alter table public.profil add constraint profil_peranan_check check (peranan in ('PGB','GPM','ADMIN'));

commit;
select 'Rollback Fasa 2 selesai' as hasil;
