# Worship Hub 🎵

App para guardar **músicas e vídeos musicais no GitHub** e tocar tudo num player integrado.

**Site:** https://dlard707.github.io/worship-hub/

## Como funciona

- `index.html` — o app (player de áudio fixo embaixo, player de vídeo em tela cheia,
  busca e filtros Músicas/Vídeos).
- `catalogo.json` — a lista de itens. Cada item tem título, artista, tipo
  (`musica`/`video`), fonte (`arquivo`, `youtube`, `vimeo` ou `link`) e `url`.
- `musicas/` e `videos/` — os arquivos guardados neste repositório.
- Vídeos podem ser arquivos daqui ou links do YouTube/Vimeo — tocam dentro do app.

## Admin: adicionar e eliminar

No app, toque em **🔐 Admin** e entre com o usuário admin. Logado, aparecem o
**＋ Adicionar** (link do YouTube/Vimeo ou arquivo do aparelho, com título, banda e
créditos) e a lixeira em cada card para eliminar (arquivos também são apagados do
repositório).

A segurança fica fora do site:

- O login é conferido pelo **Supabase Auth** (projeto `worship-hub`, região São Paulo);
  usuário e senha não estão neste código, e cadastros públicos estão desligados.
- Quem escreve no GitHub é a Edge Function `worship-admin` no Supabase
  (código em `supabase/functions/worship-admin/index.ts`), que só aceita o admin
  autenticado e guarda o token do GitHub como segredo no Supabase.
- No site só vai a chave publicável do Supabase, que é feita para o navegador.

Depois de adicionar, o GitHub Pages atualiza o site em cerca de 1 minuto.

## Observações

- Arquivos grandes (vídeos longos) pesam no repositório e demoram para subir pelo
  navegador; para vídeos grandes, prefira link do YouTube/Vimeo.
- O app é instalável no celular (PWA): abra o site e use "Adicionar à tela inicial".
