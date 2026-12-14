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

## Adicionar música ou vídeo

No próprio app, toque em **＋ Adicionar**: cole um link ou escolha um arquivo do
aparelho. Para salvar, o app pede um
[token do GitHub](https://github.com/settings/personal-access-tokens/new)
(fine-grained, só neste repositório, permissão **Contents: Read and write**).
O token fica guardado apenas no navegador de quem usa — nunca entra no repositório.

Depois de adicionar, o GitHub Pages atualiza o site em cerca de 1 minuto.

## Observações

- Arquivos grandes (vídeos longos) pesam no repositório e demoram para subir pelo
  navegador; para vídeos grandes, prefira link do YouTube/Vimeo.
- O app é instalável no celular (PWA): abra o site e use "Adicionar à tela inicial".
