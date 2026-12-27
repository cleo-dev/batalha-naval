// Gera as imagens de public/arte a partir dos modelos 3D: npm run arte [filtro]
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const filtro = process.argv[2] ?? '';
const saida = new URL('../public/arte/', import.meta.url);
mkdirSync(saida, { recursive: true });
const servidor = await createServer({ root: new URL('.', import.meta.url).pathname.replace(/^\/(\w:)/, '$1').replaceAll('%20', ' '), configFile: false, base: '/', server: { port: 4555, host: '127.0.0.1' }, logLevel: 'silent' });
await servidor.listen();
const navegador = await chromium.launch({ channel: process.env.CI ? undefined : 'msedge', args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

const tarefas = [];
for (const id of ['porta_avioes', 'cruzador', 'destroyer', 'fragata', 'submarino', 'corveta', 'boia'])
  for (const vista of id === 'boia' ? ['iso-h', 'topo'] : ['iso-h', 'iso-v', 'topo'])
    for (const afundado of [false, true]) tarefas.push({ nome: `${id}-${vista}${afundado ? '-afundado' : ''}`, fazer: ['peca', id, vista, afundado] });
for (const id of ['porta_avioes', 'cruzador', 'destroyer', 'fragata', 'submarino', 'corveta']) tarefas.push({ nome: `cena-${id}`, fazer: ['perfil', id] });
for (const nome of ['aviao', 'explosao', 'coluna', 'fumaca']) tarefas.push({ nome: `cena-${nome}`, fazer: [nome] });
tarefas.push({ nome: 'baia', fazer: ['baia'] }, { nome: 'agua', fazer: ['agua'] }, { nome: 'fogo', fazer: ['fogo'] });
for (let n = 0; n < 8; n++) tarefas.push({ nome: `capitao-${n}`, fazer: ['capitao', n] });
const fila = tarefas.filter((t) => t.nome.includes(filtro));

let total = 0;
await Promise.all(Array.from({ length: Math.min(4, fila.length) }, async () => {
  const pagina = await navegador.newPage();
  pagina.on('pageerror', (e) => console.error(String(e)));
  pagina.on('console', (m) => m.type() === 'error' && !m.text().includes('404') && console.error(m.text().slice(0, 300)));
  await pagina.goto('http://127.0.0.1:4555/index.html');
  await pagina.waitForFunction(() => window.pronto, null, { timeout: 30_000 });
  for (let t = fila.shift(); t; t = fila.shift()) {
    const url = await pagina.evaluate(([f, ...a]) => window[f]?.(...a), t.fazer);
    if (!url) continue;
    const dados = Buffer.from(url.split(',')[1], 'base64');
    total += dados.length;
    writeFileSync(new URL(`${t.nome}.webp`, saida), dados);
  }
}));
console.log(`${Math.round(total / 1024)} KB gerados`);
await navegador.close();
await servidor.close();
