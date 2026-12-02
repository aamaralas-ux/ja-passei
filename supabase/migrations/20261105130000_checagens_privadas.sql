-- As checagens de autorização ficam num esquema que a API não expõe.
-- O site pergunta tudo de uma vez por public.minha_conta(), que roda com as permissões de quem chama.

create schema if not exists privado;
revoke all on schema privado from public, anon;
grant usage on schema privado to authenticated;

create function privado.esta_autorizado() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.autorizados a where a.email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;
create function privado.eh_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.autorizados a where a.email = lower(coalesce(auth.jwt() ->> 'email', '')) and a.admin);
$$;
revoke execute on function privado.esta_autorizado(), privado.eh_admin() from public, anon;
grant execute on function privado.esta_autorizado(), privado.eh_admin() to authenticated;

alter policy estado_le on public.estado
  using (user_id = (select auth.uid()) and (select privado.esta_autorizado()));
alter policy estado_cria on public.estado
  with check (user_id = (select auth.uid()) and (select privado.esta_autorizado()));
alter policy estado_altera on public.estado
  using (user_id = (select auth.uid()) and (select privado.esta_autorizado()))
  with check (user_id = (select auth.uid()) and (select privado.esta_autorizado()));
alter policy estado_apaga on public.estado
  using (user_id = (select auth.uid()) and (select privado.esta_autorizado()));
alter policy autorizados_admin_le on public.autorizados using ((select privado.eh_admin()));
alter policy autorizados_admin_inclui on public.autorizados with check ((select privado.eh_admin()));
alter policy autorizados_admin_remove on public.autorizados
  using ((select privado.eh_admin()) and email <> lower(coalesce((select auth.jwt()) ->> 'email', '')));

drop function public.esta_autorizado();
drop function public.eh_admin();

create function public.minha_conta() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('autorizado', privado.esta_autorizado(), 'admin', privado.eh_admin());
$$;
revoke execute on function public.minha_conta() from public, anon;
grant execute on function public.minha_conta() to authenticated;
