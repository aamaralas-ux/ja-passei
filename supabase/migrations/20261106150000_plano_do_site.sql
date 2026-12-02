-- Quem usa o plano embutido do site (a PLANO-EMBUTIDO) e quem monta o próprio plano no primeiro acesso.
-- Contas criadas pela tela Pessoas autorizadas começam com plano_do_site = false.
alter table public.autorizados add column plano_do_site boolean not null default false;
update public.autorizados set plano_do_site = true where email = 'admin@seu-site.vercel.app';

create function privado.plano_do_site() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select a.plano_do_site from public.autorizados a
                    where a.email = lower(coalesce(auth.jwt() ->> 'email', ''))), false);
$$;
revoke execute on function privado.plano_do_site() from public, anon;
grant execute on function privado.plano_do_site() to authenticated;

create or replace function public.minha_conta() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('autorizado', privado.esta_autorizado(), 'admin', privado.eh_admin(),
                            'planoDoSite', privado.plano_do_site());
$$;
