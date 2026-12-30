-- AI-LIBTRACK 2.0 — ROLLBACK Fasa 3 (membuang jadual Fasa 3 sahaja; Fasa 2 & data pengurusan tidak disentuh)
begin;
drop table if exists public.notis, public.cadangan_ai, public.intervensi_bacaan, public.kunci_kuiz, public.kuiz, public.saringan_bacaan cascade;
drop function if exists public.pendidik_murid(uuid);
commit;
select 'Rollback Fasa 3 selesai' as hasil;
