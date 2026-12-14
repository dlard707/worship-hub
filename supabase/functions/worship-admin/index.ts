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

function escHtml(t: string) {
  return String(t ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}

// Página de compartilhamento de um item: card bonito (Open Graph) com o nome
// da música e redirecionamento para o app já na música (?musica=<id>).
function paginaCompartilhar(item: Record<string, unknown>) {
  const titulo = escHtml(String(item.titulo || ""));
  const artista = escHtml(String(item.artista || ""));
  const creditos = (Array.isArray(item.creditos) ? item.creditos : [])
    .map((c: { papel: string; nome: string }) => escHtml(c.papel) + ": " + escHtml(c.nome))
    .join(" · ");
  const nomeCompleto = titulo + (artista ? " — " + artista : "");
  const descricao = "Ouça louvores ao vivo!" + (creditos ? " " + creditos : "");
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<title>${nomeCompleto} | Worship Hub</title>
<meta name="description" content="Ouça &quot;${titulo}&quot;${artista ? " — " + artista : ""}. ${descricao}">
<meta property="og:title" content="▶ ${nomeCompleto}">
<meta property="og:description" content="${descricao}">
<meta property="og:type" content="music.song">
<meta property="og:url" content="https://dlard707.github.io/worship-hub/compartilhar/${item.id}.html">
<meta property="og:image" content="https://dlard707.github.io/worship-hub/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="▶ ${nomeCompleto}">
<meta name="twitter:description" content="${descricao}">
<meta name="twitter:image" content="https://dlard707.github.io/worship-hub/og-image.png">
<meta http-equiv="refresh" content="0; url=../?musica=${item.id}">
<script>location.replace("../?musica=${item.id}");</script>
</head>
<body style="font-family:system-ui,sans-serif;background:#120b24;color:#f4f0ff;text-align:center;padding:60px 20px">
<p style="font-size:64px">▶</p>
<h1>${titulo}</h1>
${artista ? `<p>${artista}</p>` : ""}
<p><a style="color:#f5c451;font-size:20px" href="../?musica=${item.id}">Ouvir no Worship Hub</a></p>
</body>
</html>
`;
}

function paraBase64Texto(texto: string) {
  const bytes = new TextEncoder().encode(texto);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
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
      try {
        await gh(token, "PUT", "/contents/compartilhar/" + item.id + ".html", {
          message: "Worship Hub: página de compartilhamento de " + titulo,
          content: paraBase64Texto(paginaCompartilhar(item)),
        });
      } catch (_e) { /* item já catalogado; página pode ser gerada depois */ }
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
      try {
        const pag = await gh(token, "GET", "/contents/compartilhar/" + item.id + ".html");
        await gh(token, "DELETE", "/contents/compartilhar/" + item.id + ".html", {
          message: "Worship Hub: apaga página de compartilhamento de " + item.titulo,
          sha: pag.sha,
        });
      } catch (_e) { /* página já não existia */ }
      return json({ ok: true, catalogo: nova });
    }


    if (corpo.acao === "live") {
      const conteudo = JSON.stringify({
        ativo: !!corpo.ativo,
        titulo: String(corpo.titulo || "").trim(),
        link: String(corpo.link || "").trim(),
      }, null, 2) + "\n";
      let shaLive: string | undefined;
      try {
        const atual = await gh(token, "GET", "/contents/live.json");
        shaLive = atual.sha;
      } catch (_e) { /* live.json ainda não existe */ }
      await gh(token, "PUT", "/contents/live.json", {
        message: corpo.ativo ? "Worship Hub: ativa live" : "Worship Hub: encerra live",
        content: paraBase64Texto(conteudo),
        ...(shaLive ? { sha: shaLive } : {}),
      });
      return json({ ok: true, live: JSON.parse(conteudo) });
    }

    return json({ erro: "Ação desconhecida." }, 400);
  } catch (e) {
    return json({ erro: e instanceof Error ? e.message : String(e) }, 500);
  }
});
