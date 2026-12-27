// Compila o jogo como na publicação e serve os arquivos: os testes veem o mesmo CSS e JS que vão ao ar.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const BASE = '/batalha-naval/';
const pasta = fileURLToPath(new URL('../../.site-de-teste/', import.meta.url));
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff' };

await build({ logLevel: 'error', build: { outDir: pasta, emptyOutDir: true } });

createServer((pedido, resposta) => {
  const caminho = decodeURIComponent(new URL(pedido.url, 'http://x').pathname);
  const arquivo = caminho.startsWith(BASE) ? normalize(join(pasta, caminho.slice(BASE.length) || 'index.html')) : '';
  if (!arquivo.startsWith(normalize(pasta)) || !existsSync(arquivo) || !statSync(arquivo).isFile()) {
    resposta.writeHead(404).end();
    return;
  }
  resposta.writeHead(200, { 'content-type': TIPOS[extname(arquivo)] ?? 'application/octet-stream' });
  createReadStream(arquivo).pipe(resposta);
}).listen(Number(process.env.PORTA), '127.0.0.1');
