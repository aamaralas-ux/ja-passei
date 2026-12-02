-- A opção de tirar dúvidas com o Claude saiu do site (pedido de 25/11/2026): apaga as chaves guardadas e as funções.
drop function if exists public.salvar_chave_claude(text);
drop function if exists public.apagar_chave_claude();
drop function if exists public.minha_chave_claude();
drop table if exists public.chaves_api;
