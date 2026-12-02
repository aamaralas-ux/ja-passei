-- Chave da API do Claude de cada pessoa (Configurações → Claude), para a função "duvida".
-- O navegador não lê nem escreve a tabela: só chama salvar_chave_claude / apagar_chave_claude / minha_chave_claude,
-- e esta última diz só se existe e os 4 últimos caracteres. A função "duvida" lê a chave com a chave secreta do servidor.
create table public.chaves_api (
  user_id uuid primary key references auth.users (id) on delete cascade,
  anthropic text not null check (char_length(anthropic) between 20 and 300),
  atualizado_em timestamptz not null default now()
);
alter table public.chaves_api enable row level security;
revoke all on public.chaves_api from authenticated, anon;

create function public.minha_chave_claude() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('tem', count(*) > 0, 'final', max(right(c.anthropic, 4)), 'em', max(c.atualizado_em))
  from public.chaves_api c where c.user_id = (select auth.uid());
$$;

create function public.salvar_chave_claude(chave text) returns json
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'sem_login'; end if;
  chave := btrim(coalesce(chave, ''));
  -- o PostgreSQL não aceita repetição acima de 255 numa expressão regular: o tamanho máximo vai à parte
  if char_length(chave) > 300 or chave !~ '^sk-ant-[A-Za-z0-9_-]{20,}$' then raise exception 'chave_invalida'; end if;
  insert into public.chaves_api (user_id, anthropic, atualizado_em) values ((select auth.uid()), chave, now())
  on conflict (user_id) do update set anthropic = excluded.anthropic, atualizado_em = now();
  return public.minha_chave_claude();
end $$;

create function public.apagar_chave_claude() returns json
language sql security definer set search_path = '' as $$
  delete from public.chaves_api where user_id = (select auth.uid());
  select json_build_object('tem', false);
$$;

revoke execute on function public.minha_chave_claude(), public.salvar_chave_claude(text), public.apagar_chave_claude() from public, anon;
grant execute on function public.minha_chave_claude(), public.salvar_chave_claude(text), public.apagar_chave_claude() to authenticated;
