-- Verificação das regras de acesso (RLS), da autorização e do gancho de cadastro.
-- Roda tudo numa transação e termina com um erro proposital que lista os resultados:
-- assim nada fica gravado no banco. Cada caso aparece como "nome=true" (passou) ou "nome=false".
begin;
create temp table r(caso text, ok boolean);
grant insert, select on r to authenticated, anon, supabase_auth_admin;

insert into auth.users(id, email) values
 ('00000000-0000-4000-8000-00000000000a', 'a@teste.com'),
 ('00000000-0000-4000-8000-00000000000b', 'b@teste.com'),
 ('00000000-0000-4000-8000-00000000000c', 'admin@seu-site.vercel.app');
insert into public.autorizados(email, admin) values ('a@teste.com', false), ('b@teste.com', false);

-- A grava e lê a própria linha
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","email":"a@teste.com","role":"authenticated"}', true);
insert into public.estado(caminho, dados) values ('aulas', '{"x":1}');
insert into r select 'A le a propria linha', count(*) = 1 from public.estado where caminho = 'aulas';
insert into r select 'A ve so as proprias linhas', count(*) = 1 from public.estado;

-- B não vê, não altera e não cria linha em nome de A
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","email":"b@teste.com","role":"authenticated"}', true);
insert into r select 'B nao ve a linha de A', count(*) = 0 from public.estado;
with u as (update public.estado set dados = '{"x":2}' where user_id = '00000000-0000-4000-8000-00000000000a' returning 1)
 insert into r select 'B nao altera a linha de A', count(*) = 0 from u;
do $$ begin
 insert into public.estado(user_id, caminho, dados) values ('00000000-0000-4000-8000-00000000000a', 'invasao', '{}');
 insert into r values ('B nao cria linha em nome de A', false);
exception when others then insert into r values ('B nao cria linha em nome de A', true); end $$;

-- A removida da lista perde o acesso aos próprios dados
reset role;
delete from public.autorizados where email = 'a@teste.com';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","email":"a@teste.com","role":"authenticated"}', true);
insert into r select 'A removida nao le', count(*) = 0 from public.estado;
insert into r select 'A removida nao esta autorizada', not (public.minha_conta() ->> 'autorizado')::boolean;

-- e-mail com maiúsculas vindo do Google
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000c","email":"admin@seu-site.vercel.app","role":"authenticated"}', true);
insert into r select 'admin com maiusculas e admin', (public.minha_conta() ->> 'admin')::boolean;
insert into r select 'admin com maiusculas esta autorizado', (public.minha_conta() ->> 'autorizado')::boolean;
insert into r select 'admin le autorizados', count(*) >= 2 from public.autorizados;
with d as (delete from public.autorizados where email = 'admin@seu-site.vercel.app' returning 1)
 insert into r select 'admin nao apaga o proprio e-mail', count(*) = 0 from d;
insert into public.autorizados(email) values ('novo@teste.com');
insert into r select 'admin inclui e-mail', count(*) = 1 from public.autorizados where email = 'novo@teste.com';
with d as (delete from public.autorizados where email = 'novo@teste.com' returning 1)
 insert into r select 'admin remove e-mail', count(*) = 1 from d;
do $$ begin
 insert into public.autorizados(email) values ('Fulano@Teste.com');
 insert into r values ('banco recusa e-mail com maiuscula', false);
exception when check_violation then insert into r values ('banco recusa e-mail com maiuscula', true); end $$;

-- quem não é admin não lê nem altera a lista
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","email":"b@teste.com","role":"authenticated"}', true);
insert into r select 'nao admin nao le autorizados', count(*) = 0 from public.autorizados;
insert into r select 'nao admin nao e admin', not (public.minha_conta() ->> 'admin')::boolean;
insert into r select 'nao admin esta autorizado', (public.minha_conta() ->> 'autorizado')::boolean;
do $$ begin
 insert into public.autorizados(email) values ('intruso@teste.com');
 insert into r values ('nao admin nao inclui e-mail', false);
exception when others then insert into r values ('nao admin nao inclui e-mail', true); end $$;

-- visitante sem login não lê nada
reset role;
set local role anon;
do $$ declare n int; begin
 select count(*) into n from public.estado;
 insert into r values ('anon nao le estado', n = 0);
exception when others then insert into r values ('anon nao le estado', true); end $$;
do $$ declare n int; begin
 select count(*) into n from public.autorizados;
 insert into r values ('anon nao le autorizados', n = 0);
exception when others then insert into r values ('anon nao le autorizados', true); end $$;

-- gancho de cadastro: o papel do Supabase Auth não pode ser assumido por SQL,
-- então a função é chamada direto e as permissões desse papel são conferidas no catálogo
reset role;
insert into r select 'papel do login executa o gancho', has_function_privilege('supabase_auth_admin', 'public.hook_so_autorizados(jsonb)', 'execute');
insert into r select 'papel do login le autorizados', has_table_privilege('supabase_auth_admin', 'public.autorizados', 'select');
insert into r select 'politica de leitura para o papel do login', exists (select 1 from pg_policies where tablename = 'autorizados' and 'supabase_auth_admin' = any(roles) and cmd = 'SELECT');
insert into r select 'logado nao executa o gancho', not has_function_privilege('authenticated', 'public.hook_so_autorizados(jsonb)', 'execute');
insert into r select 'checagens fora do esquema publico', not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prosecdef);
insert into r select 'visitante nao chama minha_conta', not has_function_privilege('anon', 'public.minha_conta()', 'execute');
insert into r select 'gancho aceita autorizado com maiusculas', public.hook_so_autorizados('{"user":{"email":"B@Teste.com"}}'::jsonb) = '{}'::jsonb;
insert into r select 'gancho recusa nao autorizado', (public.hook_so_autorizados('{"user":{"email":"x@y.com"}}'::jsonb) -> 'error' ->> 'http_code') = '403';
insert into r select 'gancho usa a mensagem combinada', (public.hook_so_autorizados('{"user":{"email":"x@y.com"}}'::jsonb) -> 'error' ->> 'message') = 'Este e-mail não está autorizado. Peça acesso a quem administra o site.';

-- quem usa o plano embutido (PLANO-EMBUTIDO) e quem monta o próprio plano
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000c","email":"admin@seu-site.vercel.app","role":"authenticated"}', true);
insert into r select 'admin usa o plano do site', (public.minha_conta() ->> 'planoDoSite')::boolean;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","email":"b@teste.com","role":"authenticated"}', true);
insert into r select 'conta nova monta o proprio plano', not (public.minha_conta() ->> 'planoDoSite')::boolean;
insert into r select 'conta nova sem permissao de recomecar', not (public.minha_conta() ->> 'podeRecomecar')::boolean;
reset role;
do $$ declare s text; f int; begin
 select string_agg(caso || '=' || ok, '; ' order by caso), count(*) filter (where not ok) into s, f from r;
 raise exception 'RESULTADO (% falhas): %', f, s;
end $$;
