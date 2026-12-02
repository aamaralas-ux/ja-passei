-- Login por nome de usuário: a conta que administra passa a ser o usuário admin,
-- guardado como admin@seu-site.vercel.app (identificador; nenhum e-mail é enviado).
update public.autorizados
   set email = 'admin@seu-site.vercel.app'
 where email = 'admin@exemplo.com';
