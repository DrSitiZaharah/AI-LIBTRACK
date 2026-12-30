-- AI-LIBTRACK 2.0 — Fasa 6 pembaikan: elak rekursi polisi RLS antara kajian <-> kajian_kelas.
-- Hanya menggantikan polisi (tiada data diubah). Fungsi security definer membaca jadual tanpa memicu RLS semula.
create or replace function public.kajian_sekolah_saya(k uuid) returns boolean language sql stable security definer set search_path = public
  as $f$ select exists (select 1 from public.kajian where id = k and sekolah_id = public.awan_sekolah()) $f$;
create or replace function public.kajian_kelas_guru(k uuid) returns boolean language sql stable security definer set search_path = public
  as $f$ select exists (select 1 from public.kajian_kelas where kajian_id = k and kelas_id in (select public.kelas_guru_saya())) $f$;

drop policy if exists kj_baca on public.kajian;
drop policy if exists kk_baca on public.kajian_kelas;
drop policy if exists kk_tulis on public.kajian_kelas;
drop policy if exists pk_baca on public.peserta_kajian;
drop policy if exists rk_baca on public.respons_kajian;

create policy kj_baca on public.kajian for select to authenticated using (
  sekolah_id = public.awan_sekolah() and (public.penyelidik() or public.kajian_kelas_guru(id)));
create policy kk_baca on public.kajian_kelas for select to authenticated using (
  (public.penyelidik() and public.kajian_sekolah_saya(kajian_id)) or kelas_id in (select public.kelas_guru_saya()));
create policy kk_tulis on public.kajian_kelas for all to authenticated
  using (public.penyelidik() and public.kajian_sekolah_saya(kajian_id))
  with check (public.penyelidik() and public.kajian_sekolah_saya(kajian_id)
    and exists (select 1 from public.kelas c where c.id = kelas_id and c.sekolah_id = public.awan_sekolah()));
create policy pk_baca on public.peserta_kajian for select to authenticated using (public.penyelidik() and public.kajian_sekolah_saya(kajian_id));
create policy rk_baca on public.respons_kajian for select to authenticated using (
  murid_id = public.saya_murid() or (public.penyelidik() and public.kajian_sekolah_saya(kajian_id)));

select 'Pembaikan RLS Fasa 6 selesai' as hasil;
