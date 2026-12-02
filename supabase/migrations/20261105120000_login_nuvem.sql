-- Login com Google e dados na nuvem do Já Passei.
-- estado: um registro por documento do site, por pessoa.
-- autorizados: e-mails que podem criar conta; admin administra a lista.

create table public.autorizados (
  email text primary key check (email = lower(email) and position('@' in email) > 1),
  admin boolean not null default false,
  incluido_em timestamptz not null default now()
);
alter table public.autorizados enable row level security;

create table public.estado (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  caminho text not null check (length(caminho) between 1 and 200),
  dados jsonb not null,
  atualizado_em timestamptz not null default now(),
  primary key (user_id, caminho)
);
alter table public.estado enable row level security;
create index estado_user_atualizado on public.estado (user_id, atualizado_em);

-- a hora da gravação vem sempre do servidor, para a busca "o que mudou desde" não depender do relógio do aparelho
create function public.estado_toca_hora() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.atualizado_em := now();
  return new;
end $$;
create trigger estado_toca_hora before insert or update on public.estado
  for each row execute function public.estado_toca_hora();

-- quem está logado está na lista? é admin? (security definer: a lista não é legível para quem não é admin)
create function public.esta_autorizado() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.autorizados a where a.email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;
create function public.eh_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.autorizados a where a.email = lower(coalesce(auth.jwt() ->> 'email', '')) and a.admin);
$$;
revoke execute on function public.esta_autorizado(), public.eh_admin() from public, anon;
grant execute on function public.esta_autorizado(), public.eh_admin() to authenticated;

revoke all on public.estado, public.autorizados from anon;

create policy estado_le on public.estado for select to authenticated
  using (user_id = (select auth.uid()) and (select public.esta_autorizado()));
create policy estado_cria on public.estado for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.esta_autorizado()));
create policy estado_altera on public.estado for update to authenticated
  using (user_id = (select auth.uid()) and (select public.esta_autorizado()))
  with check (user_id = (select auth.uid()) and (select public.esta_autorizado()));
create policy estado_apaga on public.estado for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.esta_autorizado()));

create policy autorizados_admin_le on public.autorizados for select to authenticated
  using ((select public.eh_admin()));
create policy autorizados_admin_inclui on public.autorizados for insert to authenticated
  with check ((select public.eh_admin()));
create policy autorizados_admin_remove on public.autorizados for delete to authenticated
  using ((select public.eh_admin()) and email <> lower(coalesce((select auth.jwt()) ->> 'email', '')));

-- gancho "Before User Created": só cria conta para e-mail da lista
create function public.hook_so_autorizados(event jsonb) returns jsonb
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.autorizados a where a.email = lower(coalesce(event -> 'user' ->> 'email', ''))) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403,
    'message', 'Este e-mail não está autorizado. Peça acesso a quem administra o site.'));
end $$;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_so_autorizados(jsonb) to supabase_auth_admin;
revoke execute on function public.hook_so_autorizados(jsonb) from authenticated, anon, public;
grant select on public.autorizados to supabase_auth_admin;
create policy autorizados_gancho_le on public.autorizados for select to supabase_auth_admin using (true);

insert into public.autorizados(email, admin) values ('admin@exemplo.com', true);
