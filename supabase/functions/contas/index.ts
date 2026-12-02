// Função "contas": só quem administra o site usa. Recebe {usuario, acao}.
//   acao "criar": o nome de usuário não pode existir; inclui na lista de autorizados e cria a conta. Devolve {usuario, senha}.
//   acao "senha": a conta precisa existir; troca a senha. Devolve {usuario, senha}.
//   acao "planos": devolve {planos: {usuario: true}} com quem já montou o próprio plano (estado/plano).
//   acao "refazer": apaga o plano da pessoa (não vale para quem usa o plano do site); ela responde às perguntas de novo.
//   acao "permitirRecomeco": {usuario, valor} liga ou desliga a permissão de recomeçar do zero.
//   acao "recomecar": a própria pessoa, se liberada, apaga progresso, plano e cronograma (ficam as fichas do Caderno).
//     Grava estado/recomeco com a hora, para os outros aparelhos dela apagarem a cópia antiga, e desliga a permissão.
// A senha é sempre provisória (pelo menos 6 letras e 2 números) e a pessoa cria a própria no primeiro acesso.
// A conta é guardada como <usuario>@DOMINIO, um endereço que só serve de identificador (nenhum e-mail é enviado).
// Quem chama é conferido pela própria função (minha_conta() com o token de quem chamou), por isso verify_jwt fica desligado.
import { createClient } from "npm:@supabase/supabase-js@2.118.0";

const DOMINIO = "seu-site.vercel.app"; // o mesmo de nuvem.dominioUsuarios em dados/concurso.json
const USUARIO_OK = /^[a-z0-9][a-z0-9._-]{2,19}$/;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const resposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const chave = (nova: string, antiga: string) => {
  try { const d = JSON.parse(Deno.env.get(nova) || "{}"); if (d.default) return d.default as string; } catch (_) { /* usa a antiga */ }
  return Deno.env.get(antiga) || "";
};

// senha provisória: 7 letras e 3 números, sem os que se confundem (0/o, 1/l/i), embaralhados, em dois blocos
function senhaProvisoria(): string {
  const L = "abcdefghjkmnpqrstuvwxyz", D = "23456789";
  const r = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
  const cs = [...Array(7)].map(() => L[r(L.length)]).concat([...Array(3)].map(() => D[r(D.length)]));
  for (let i = cs.length - 1; i > 0; i--) { const j = r(i + 1); [cs[i], cs[j]] = [cs[j], cs[i]]; }
  const s = cs.join("");
  return s.slice(0, 5) + "-" + s.slice(5);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return resposta({ erro: "metodo" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const quem = createClient(url, chave("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY"), {
      global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const mc = await quem.rpc("minha_conta");
    let corpo: { usuario?: string; acao?: string; valor?: boolean } = {};
    try { corpo = await req.json(); } catch (_) { /* corpo vazio */ }
    const adm = createClient(url, chave("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY"), {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    if (corpo.acao === "recomecar") {
      if (mc.error || !mc.data || !mc.data.autorizado) return resposta({ erro: "so_admin" }, 403);
      if (!mc.data.podeRecomecar) return resposta({ erro: "sem_permissao" }, 403);
      const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      const eu = await adm.auth.getUser(token);
      if (eu.error || !eu.data.user) return resposta({ erro: "so_admin" }, 403);
      const id = eu.data.user.id, email = (eu.data.user.email || "").toLowerCase();
      const d = await adm.from("estado").delete().eq("user_id", id).neq("caminho", "notas").not("caminho", "like", "nota-%");
      if (d.error) return resposta({ erro: "banco" }, 500);
      const em = new Date().toISOString();
      const m = await adm.from("estado").upsert({ user_id: id, caminho: "recomeco", dados: { em } });
      if (m.error) return resposta({ erro: "banco" }, 500);
      const f = await adm.from("autorizados").update({ pode_recomecar: false }).eq("email", email);
      if (f.error) return resposta({ erro: "banco" }, 500);
      return resposta({ ok: true, em });
    }

    if (mc.error || !mc.data || !mc.data.admin) return resposta({ erro: "so_admin" }, 403);
    if (!["criar", "senha", "planos", "refazer", "permitirRecomeco"].includes(String(corpo.acao))) return resposta({ erro: "acao" }, 400);
    // todas as contas (o site tem poucas pessoas)
    const todas: { id: string; email?: string }[] = [];
    for (let pagina = 1; pagina <= 20; pagina++) {
      const r = await adm.auth.admin.listUsers({ page: pagina, perPage: 200 });
      if (r.error) return resposta({ erro: "contas" }, 500);
      todas.push(...r.data.users);
      if (r.data.users.length < 200) break;
    }

    if (corpo.acao === "planos") {
      const r = await adm.from("estado").select("user_id").eq("caminho", "plano");
      if (r.error) return resposta({ erro: "banco" }, 500);
      const planos: Record<string, boolean> = {};
      for (const l of r.data || []) {
        const u = todas.find((x) => x.id === l.user_id);
        if (u && (u.email || "").toLowerCase().endsWith("@" + DOMINIO)) planos[(u.email || "").toLowerCase().split("@")[0]] = true;
      }
      return resposta({ planos });
    }

    const usuario = String(corpo.usuario || "").trim().toLowerCase();
    if (!USUARIO_OK.test(usuario)) return resposta({ erro: "invalido" }, 400);
    const email = usuario + "@" + DOMINIO;
    const id = (todas.find((x) => (x.email || "").toLowerCase() === email) || { id: null }).id;

    if (corpo.acao === "permitirRecomeco") {
      const u = await adm.from("autorizados").update({ pode_recomecar: !!corpo.valor }).eq("email", email).select("email");
      if (u.error) return resposta({ erro: "banco" }, 500);
      if (!u.data || !u.data.length) return resposta({ erro: "sem_conta" }, 404);
      return resposta({ ok: true });
    }

    if (corpo.acao === "refazer") {
      if (!id) return resposta({ erro: "sem_conta" }, 404);
      const a = await adm.from("autorizados").select("plano_do_site").eq("email", email).maybeSingle();
      if (a.error) return resposta({ erro: "banco" }, 500);
      if (a.data && a.data.plano_do_site) return resposta({ erro: "plano_do_site" }, 400);
      const d = await adm.from("estado").delete().eq("user_id", id).eq("caminho", "plano");
      if (d.error) return resposta({ erro: "banco" }, 500);
      return resposta({ ok: true });
    }
    const senha = senhaProvisoria();

    if (corpo.acao === "criar") {
      const lista = await adm.from("autorizados").select("email").eq("email", email).maybeSingle();
      if (lista.error) return resposta({ erro: "banco" }, 500);
      if (id || lista.data) return resposta({ erro: "existe" }, 409);
      const ins = await adm.from("autorizados").insert({ email });
      if (ins.error) return resposta({ erro: ins.error.code === "23505" ? "existe" : "banco" }, ins.error.code === "23505" ? 409 : 500);
      const r = await adm.auth.admin.createUser({ email, password: senha, email_confirm: true, user_metadata: { trocar_senha: true } });
      if (r.error) { await adm.from("autorizados").delete().eq("email", email); return resposta({ erro: "criar" }, 500); }
      return resposta({ usuario, senha });
    }

    if (!id) return resposta({ erro: "sem_conta" }, 404);
    const r = await adm.auth.admin.updateUserById(id, { password: senha, user_metadata: { trocar_senha: true } });
    if (r.error) return resposta({ erro: "senha" }, 500);
    return resposta({ usuario, senha });
  } catch (_) {
    return resposta({ erro: "falha" }, 500);
  }
});
