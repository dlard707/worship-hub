// Worship Hub — função Admin (Supabase Edge Function)
// Só o usuário admin autenticado pode subir/eliminar itens.
// O token do GitHub fica como segredo (GITHUB_TOKEN) no Supabase, nunca no site.
import { createClient } from "jsr:@supabase/supabase-js@2";

const ADMIN_EMAIL = "dlard707@codaciencia.com";
const REPO = "dlard707/worship-hub";
const GH = "https://api.github.com/repos/" + REPO;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

async function gh(token: string, metodo: string, caminho: string, corpo?: unknown) {
  const r = await fetch(GH + caminho, {
    method: metodo,
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "User-Agent": "worship-hub-admin",
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(dados.message || ("GitHub respondeu " + r.status));
  return dados;
}

function slug(texto: string) {
  return texto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "item";
}

async function lerCatalogo(token: string) {
  const atual = await gh(token, "GET", "/contents/catalogo.json");
  const texto = new TextDecoder().decode(
    Uint8Array.from(atob(atual.content.replace(/\n/g, "")), (c) => c.charCodeAt(0)),
  );
  const itens = JSON.parse(texto);
  return { sha: atual.sha, lista: Array.isArray(itens) ? itens : (itens.itens || []) };
}

async function gravarCatalogo(token: string, sha: string, lista: unknown[], mensagem: string) {
  const texto = JSON.stringify(lista, null, 2) + "\n";
  const bytes = new TextEncoder().encode(texto);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  await gh(token, "PUT", "/contents/catalogo.json", {
    message: mensagem,
    content: btoa(bin),
    sha,
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Método não permitido" }, 405);

  // 1) Confere o login no Supabase Auth
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } },
  );
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user || user.email !== ADMIN_EMAIL) {
    return json({ erro: "Acesso negado. Faça login como admin." }, 401);
  }

  const token = Deno.env.get("GITHUB_TOKEN");
  if (!token) return json({ erro: "GITHUB_TOKEN não configurado no Supabase." }, 500);

  try {
    const corpo = await req.json();

    if (corpo.acao === "adicionar") {
      const titulo = String(corpo.titulo || "").trim();
      if (!titulo) return json({ erro: "Título é obrigatório." }, 400);
      let tipo = corpo.tipo === "video" ? "video" : "musica";
      const item: Record<string, unknown> = {
        id: slug(titulo) + "-" + Date.now().toString(36),
        titulo,
        artista: String(corpo.artista || "").trim(),
        creditos: Array.isArray(corpo.creditos) ? corpo.creditos : [],
      };
      if (corpo.arquivo?.conteudoBase64) {
        const nome = String(corpo.arquivo.nome || "arquivo");
        const ehVideo = /\.(mp4|webm|mov|mkv)$/i.test(nome);
        tipo = ehVideo ? "video" : "musica";
        const ext = (nome.match(/\.[a-z0-9]+$/i) || [""])[0].toLowerCase();
        const caminho = (tipo === "video" ? "videos/" : "musicas/") + item.id + ext;
        await gh(token, "PUT", "/contents/" + caminho, {
          message: "Worship Hub: adiciona " + titulo,
          content: corpo.arquivo.conteudoBase64,
        });
        Object.assign(item, { tipo, fonte: "arquivo", url: caminho });
      } else if (corpo.link) {
        const link = String(corpo.link).trim();
        const fonte = /youtube\.com|youtu\.be/.test(link)
          ? "youtube"
          : (/vimeo\.com/.test(link) ? "vimeo" : "link");
        if (fonte === "youtube" || fonte === "vimeo") tipo = "video";
        Object.assign(item, { tipo, fonte, url: link });
      } else {
        return json({ erro: "Envie um arquivo ou um link." }, 400);
      }
      const { sha, lista } = await lerCatalogo(token);
      lista.push(item);
      await gravarCatalogo(token, sha, lista, "Worship Hub: cataloga " + titulo);
      return json({ ok: true, catalogo: lista });
    }

    if (corpo.acao === "eliminar") {
      const { sha, lista } = await lerCatalogo(token);
      const item = lista.find((i: { id: string }) => i.id === corpo.id);
      if (!item) return json({ erro: "Item não encontrado no catálogo." }, 404);
      const nova = lista.filter((i: { id: string }) => i.id !== corpo.id);
      await gravarCatalogo(token, sha, nova, "Worship Hub: elimina " + item.titulo);
      // Se era arquivo do repositório, apaga o arquivo também
      if (item.fonte === "arquivo" && item.url) {
        try {
          const arq = await gh(token, "GET", "/contents/" + item.url);
          await gh(token, "DELETE", "/contents/" + item.url, {
            message: "Worship Hub: apaga arquivo de " + item.titulo,
            sha: arq.sha,
          });
        } catch (_e) { /* arquivo já não existia; catálogo já foi atualizado */ }
      }
      return json({ ok: true, catalogo: nova });
    }

    return json({ erro: "Ação desconhecida." }, 400);
  } catch (e) {
    return json({ erro: e instanceof Error ? e.message : String(e) }, 500);
  }
});
