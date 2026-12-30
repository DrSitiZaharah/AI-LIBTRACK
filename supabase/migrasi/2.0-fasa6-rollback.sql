-- AI-LIBTRACK 2.0 — Rollback Fasa 6 (modul penyelidikan).
-- AMARAN: memadam jadual penyelidikan dan semua respons/log di dalamnya. Eksport dahulu jika perlu.
drop table if exists public.log_eksport;
drop table if exists public.respons_kajian;
drop table if exists public.peserta_kajian;
drop table if exists public.kajian_kelas;
drop table if exists public.kajian;
drop table if exists public.instrumen_kajian;
drop function if exists public.penyelidik();

drop function if exists public.kajian_sekolah_saya(uuid);
drop function if exists public.kajian_kelas_guru(uuid);
select 'Rollback Fasa 6 selesai' as hasil;
