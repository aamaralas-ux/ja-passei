-- Recomeçar do zero: quem administra libera a pessoa (pode_recomecar = true); ela decide quando usar.
-- A função contas apaga o progresso, o plano e o cronograma da pessoa (ficam as fichas do Caderno) e desliga a marca.
alter table public.autorizados add column pode_recomecar boolean not null default false;

create function privado.pode_recomecar() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select a.pode_recomecar from public.autorizados a
                    where a.email = lower(coalesce(auth.jwt() ->> 'email', ''))), false);
$$;
revoke execute on function privado.pode_recomecar() from public, anon;
grant execute on function privado.pode_recomecar() to authenticated;

create or replace function public.minha_conta() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('autorizado', privado.esta_autorizado(), 'admin', privado.eh_admin(),
                            'planoDoSite', privado.plano_do_site(), 'podeRecomecar', privado.pode_recomecar());
$$;
