-- AI-LIBTRACK 2.0 — Fasa 7: pengukuhan keselamatan (tiada data diubah).
-- Kelemahan: pengguna bukan ADMIN boleh mengemas kini rekod 'pengguna' miliknya sendiri dan menukar medan "emel"
-- (e-mel log masuk) kepada e-mel orang lain. Pencetus awan_segerak_profil kemudian memautkan akaun Auth mangsa kepada
-- identiti/peranan penyerang (cth. GPM menurunkan akaun PGB). Pembaikan: kemas kini diri mesti mengekalkan e-mel log
-- masuk yang sama seperti dalam profil pengguna itu. ADMIN tidak terjejas.
-- Rollback: jalankan semula definisi asal dalam supabase/awan.sql (fungsi awan_boleh_tulis).
create or replace function public.awan_boleh_tulis(j text, s text, d jsonb)
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select case
    when public.awan_sekolah() is null then false
    when not public.awan_staf() then false
    when j = 'peranan_pengguna' then false
    when j = 'sekolah' then public.awan_peranan() = 'ADMIN'
    when j = 'pengguna' then public.awan_peranan() = 'ADMIN'
      or (d->>'id' = public.awan_pengguna() and d->>'peranan' = public.awan_peranan() and s = public.awan_sekolah()
          and lower(coalesce(d->>'emel', '')) = lower(coalesce((select p.emel from public.profil p where p.auth_id = auth.uid()), '')))
    when j in ('tetapan','domain_kpi') and public.awan_peranan() = 'ADMIN' then true
    else coalesce(s = public.awan_sekolah(), false)
  end
$function$;

select 'Pengukuhan keselamatan Fasa 7 selesai' as hasil;
