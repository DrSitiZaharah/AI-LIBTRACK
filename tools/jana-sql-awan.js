/* Jana supabase/awan.sql: skema awan + Data Demonstrasi + akaun demo.
   Guna: node tools/jana-sql-awan.js  (jalankan dari folder projek) */
'use strict';
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const ctx = { console, Date, Math, JSON, crypto: require('crypto').webcrypto, TextEncoder };
vm.createContext(ctx);
for (const f of ['js/util.js', 'js/db.js', 'js/seed.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
const d = vm.runInContext('Seed.build()', ctx);
const TABLES = vm.runInContext('TABLES', ctx);
const q = s => s == null ? 'null' : `'${String(s).replace(/'/g, "''")}'`;

const baris = [];
const emel = [];
for (const t of TABLES) for (const r0 of d[t]) {
  const r = { ...r0 };
  if (t === 'pengguna') { delete r.kata_laluan_awal; delete r.salt; delete r.hash; emel.push(r.emel.toLowerCase()); }
  const sek = r.sekolah_id || (t === 'sekolah' ? r.id : null);
  baris.push(`(${q(t)},${q(r.id)},${q(sek)},${q(JSON.stringify(r))}::jsonb)`);
}

const sql = `-- =====================================================================
-- AI-LIBTRACK — Skema Awan Supabase (dijana oleh tools/jana-sql-awan.js)
-- Tampal KESELURUHAN fail ini ke Supabase > SQL Editor > New query > Run.
-- Selamat dijalankan berulang kali (data sedia ada tidak ditindih).
-- =====================================================================

-- 1. Jadual rekod generik (satu baris = satu rekod aplikasi)
create table if not exists public.rekod (
  jadual      text not null,
  id          text not null,
  sekolah_id  text,
  data        jsonb not null,
  dikemaskini timestamptz not null default now(),
  primary key (jadual, id)
);
create index if not exists rekod_sekolah_idx on public.rekod (sekolah_id, jadual);

-- 2. Profil: memautkan akaun Supabase Auth kepada pengguna AI-LIBTRACK
create table if not exists public.profil (
  auth_id     uuid primary key references auth.users(id) on delete cascade,
  pengguna_id text not null,
  sekolah_id  text not null,
  peranan     text not null check (peranan in ('PGB','GPM','ADMIN')),
  emel        text
);

-- 3. Fungsi bantuan keselamatan
create or replace function public.awan_sekolah() returns text language sql stable security definer set search_path = public
  as $f$ select sekolah_id from public.profil where auth_id = auth.uid() $f$;
create or replace function public.awan_peranan() returns text language sql stable security definer set search_path = public
  as $f$ select peranan from public.profil where auth_id = auth.uid() $f$;
create or replace function public.awan_pengguna() returns text language sql stable security definer set search_path = public
  as $f$ select pengguna_id from public.profil where auth_id = auth.uid() $f$;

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

-- 4. Row Level Security: setiap sekolah hanya melihat data sendiri
alter table public.rekod  enable row level security;
alter table public.profil enable row level security;

drop policy if exists rekod_baca   on public.rekod;
drop policy if exists rekod_tambah on public.rekod;
drop policy if exists rekod_ubah   on public.rekod;
drop policy if exists rekod_padam  on public.rekod;
drop policy if exists profil_baca  on public.profil;

create policy rekod_baca on public.rekod for select to authenticated using (
  sekolah_id = public.awan_sekolah()
  or (sekolah_id is null and jadual = 'peranan_pengguna')
  or jadual = 'sekolah'
  or (jadual = 'pengguna' and public.awan_peranan() = 'ADMIN'));
create policy rekod_tambah on public.rekod for insert to authenticated with check (public.awan_boleh_tulis(jadual, sekolah_id, data));
create policy rekod_ubah on public.rekod for update to authenticated
  using (public.awan_boleh_tulis(jadual, sekolah_id, data)) with check (public.awan_boleh_tulis(jadual, sekolah_id, data));
create policy rekod_padam on public.rekod for delete to authenticated using (public.awan_boleh_tulis(jadual, sekolah_id, data));
create policy profil_baca on public.profil for select to authenticated using (auth_id = auth.uid());

revoke all on public.rekod, public.profil from anon;
grant select, insert, update, delete on public.rekod to authenticated;
grant select on public.profil to authenticated;

-- 5. Pautan automatik akaun <-> pengguna (berdasarkan e-mel didaftarkan Pentadbir)
create or replace function public.awan_pautan_auth() returns trigger language plpgsql security definer set search_path = public as $f$
declare d jsonb;
begin
  select data into d from public.rekod where jadual = 'pengguna' and lower(data->>'emel') = lower(new.email) limit 1;
  if d is not null then
    insert into public.profil (auth_id, pengguna_id, sekolah_id, peranan, emel)
    values (new.id, d->>'id', d->>'sekolah_id', d->>'peranan', lower(new.email))
    on conflict (auth_id) do update set pengguna_id = excluded.pengguna_id, sekolah_id = excluded.sekolah_id, peranan = excluded.peranan, emel = excluded.emel;
  end if;
  return new;
end $f$;
drop trigger if exists awan_auth_baru on auth.users;
create trigger awan_auth_baru after insert on auth.users for each row execute function public.awan_pautan_auth();

create or replace function public.awan_segerak_profil() returns trigger language plpgsql security definer set search_path = public as $f$
begin
  insert into public.profil (auth_id, pengguna_id, sekolah_id, peranan, emel)
  select u.id, new.data->>'id', new.data->>'sekolah_id', new.data->>'peranan', lower(u.email)
  from auth.users u where lower(u.email) = lower(new.data->>'emel')
  on conflict (auth_id) do update set pengguna_id = excluded.pengguna_id, sekolah_id = excluded.sekolah_id, peranan = excluded.peranan, emel = excluded.emel;
  return new;
end $f$;
drop trigger if exists awan_pengguna_ubah on public.rekod;
create trigger awan_pengguna_ubah after insert or update on public.rekod for each row
  when (new.jadual = 'pengguna') execute function public.awan_segerak_profil();

-- 6. Realtime: perubahan dihantar serta-merta kepada pengguna lain
do $f$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'rekod') then
    alter publication supabase_realtime add table public.rekod;
  end if;
end $f$;

-- 7. Data Demonstrasi (${baris.length} rekod)
insert into public.rekod (jadual, id, sekolah_id, data) values
${baris.join(',\n')}
on conflict (jadual, id) do nothing;

-- 8. Akaun demonstrasi (kata laluan: Demo@123)
do $f$
declare e text; uid uuid;
begin
  foreach e in array array[${emel.map(q).join(', ')}] loop
    if not exists (select 1 from auth.users where lower(email) = e) then
      uid := gen_random_uuid();
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token,
        email_change_token_current, phone_change, phone_change_token, reauthentication_token)
      values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', e,
        extensions.crypt('Demo@123', extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '', '', '', '', '');
      insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values (gen_random_uuid(), uid, uid::text, jsonb_build_object('sub', uid::text, 'email', e, 'email_verified', true), 'email', now(), now(), now());
    end if;
  end loop;
end $f$;

-- Pastikan semua akaun sedia ada dipautkan kepada profil
insert into public.profil (auth_id, pengguna_id, sekolah_id, peranan, emel)
select u.id, r.data->>'id', r.data->>'sekolah_id', r.data->>'peranan', lower(u.email)
from auth.users u join public.rekod r on r.jadual = 'pengguna' and lower(r.data->>'emel') = lower(u.email)
on conflict (auth_id) do update set pengguna_id = excluded.pengguna_id, sekolah_id = excluded.sekolah_id, peranan = excluded.peranan, emel = excluded.emel;

select 'AI-LIBTRACK sedia: ' || (select count(*) from public.rekod) || ' rekod, ' || (select count(*) from public.profil) || ' akaun dipautkan.' as status;
`;
fs.writeFileSync(path.join(root, 'supabase', 'awan.sql'), sql);
console.log('Ditulis supabase/awan.sql —', baris.length, 'rekod,', emel.length, 'akaun,', sql.length, 'aksara');
