import { expect, test, type Page } from '@playwright/test';
import { casasDa, frotaValida, type Peca } from '../../src/regras/pecas';
import { NOMES, type PecaId } from '../../src/regras/constantes';
import { criar, entrar, posicionando, salvo } from './apoio';

// Páginas esquecidas abertas seguem animando e roubam a máquina dos testes seguintes.
test.afterEach(({ browser }) => Promise.all(browser.contexts().map((c) => c.close())).then(() => {}));

type Ponto = { x: number; y: number };

async function naTela(browser: Parameters<typeof criar>[0], opcoes?: Parameters<typeof criar>[2]): Promise<Page> {
  const { pagina, link } = await criar(browser, 'Ana', opcoes);
  await entrar(browser, link);
  await posicionando(pagina);
  await pagina.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('.peca')].every((p) => p.complete && p.naturalWidth));
  return pagina;
}

const frota = async (p: Page) => (await salvo(p)).rascunho;
const aPeca = async (p: Page, id: PecaId): Promise<Peca> => (await frota(p)).find((x) => x.id === id)!;

/** Pontos bem dentro da pintura de cada peça, sem outra peça na frente: do alto do mastro à linha d'água. */
const pontosVisiveis = (p: Page): Promise<Ponto[][]> =>
  p.evaluate(() => {
    const pecas = [...document.querySelectorAll<HTMLImageElement>('.posicionar .peca')];
    const lidas = pecas.map((img) => {
      const tela = document.createElement('canvas');
      [tela.width, tela.height] = [img.naturalWidth, img.naturalHeight];
      const g = tela.getContext('2d')!;
      g.drawImage(img, 0, 0);
      return { q: img.getBoundingClientRect(), z: Number(img.style.zIndex), d: g.getImageData(0, 0, tela.width, tela.height) };
    });
    const cheio = ({ q, d }: (typeof lidas)[number], x: number, y: number) => {
      const [u, v] = [Math.floor(((x - q.left) / q.width) * d.width), Math.floor(((y - q.top) / q.height) * d.height)];
      return u >= 0 && v >= 0 && u < d.width && v < d.height && d.data[(v * d.width + u) * 4 + 3]! > 200;
    };
    return lidas.map((peca) => {
      const pontos: { x: number; y: number }[] = [];
      for (let y = Math.ceil(peca.q.top); y < peca.q.bottom; y += 4) {
        for (let x = Math.ceil(peca.q.left); x < peca.q.right; x += 4) {
          const firme = [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].every(([a, b]) => cheio(peca, x + a!, y + b!));
          const coberta = lidas.some((o) => o.z > peca.z && [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].some(([a, b]) => cheio(o, x + a!, y + b!)));
          if (firme && !coberta) pontos.push({ x, y });
        }
      }
      return pontos;
    });
  });

test('T-58: na vista isométrica, clicar em qualquer parte visível de uma peça escolhe essa peça', async ({ browser }) => {
  const ana = await naTela(browser);
  const ids = (await frota(ana)).map((p) => p.id);
  // As imagens entram na camada do fundo para a frente; o nome no aviso diz qual foi escolhida.
  const achados = new Set<string>();
  for (const pontos of await pontosVisiveis(ana)) {
    expect(pontos.length).toBeGreaterThan(0);
    const nomes = new Set<string>();
    for (const parte of [0, 0.25, 0.5, 0.75, 0.99]) {
      const { x, y } = pontos[Math.floor(parte * pontos.length)]!;
      await ana.mouse.click(x, y);
      nomes.add((await ana.locator('.dica').innerText()).split(':')[0]!);
      await ana.keyboard.press('Escape');
    }
    expect([...nomes]).toHaveLength(1);
    for (const n of nomes) achados.add(n);
  }
  expect([...achados].sort()).toEqual([...new Set(ids.map((id) => NOMES[id].replace(/ \d$/, '')))].sort());
});

for (const [vista, opcoes] of [['isométrica', {}], ['plana', { viewport: { width: 700, height: 900 } }]] as const) {
  test(`T-59: arrastar na vista ${vista} segue o ponteiro, nunca sobrepõe e gira no meio do caminho`, async ({ browser }) => {
    const ana = await naTela(browser, opcoes);
    const centro = (id: string) =>
      ana.evaluate((n) => {
        const q = [...document.querySelectorAll<HTMLImageElement>('.peca')].find((p) => p.src.includes(n))!.getBoundingClientRect();
        return { x: q.x + q.width / 2, y: q.y + q.height / 2 };
      }, id);
    const quadro = (await ana.locator('.moldura').boundingBox())!;
    const antes = await aPeca(ana, 'porta_avioes');
    const inicio = await centro('porta_avioes');
    await ana.mouse.move(inicio.x, inicio.y);
    await ana.mouse.down();
    // Vai para fora da grade: a peça encosta na borda em vez de parar de seguir.
    await ana.mouse.move(quadro.x + quadro.width / 2, quadro.y + quadro.height - 4, { steps: 8 });
    await expect(ana.locator('.peca.solta')).toHaveCount(1);
    await ana.keyboard.press('r');
    await expect(ana.locator('.casa[data-lugar]')).toHaveCount(12);
    await ana.mouse.move(quadro.x + quadro.width / 2, quadro.y + quadro.height / 2, { steps: 8 });
    await ana.mouse.up();
    await expect(ana.locator('.peca.solta')).toHaveCount(0);
    const depois = await aPeca(ana, 'porta_avioes');
    // Pousou girada perto do centro, ou voltou inteira se não havia vaga.
    if (await ana.getByText('Não há espaço ali').isVisible()) expect(depois).toEqual(antes);
    else expect(depois.o).not.toBe(antes.o);
    expect(frotaValida(await frota(ana))).toBe(true);
  });
}

for (const [vista, opcoes] of [['isométrica', {}], ['plana', { viewport: { width: 700, height: 900 } }]] as const) {
  test(`T-63: na vista ${vista}, cada peça fica exatamente sobre as próprias casas`, async ({ browser }) => {
    const ana = await naTela(browser, opcoes);
    const pecas = (await frota(ana)).map((p) => ({ tipo: p.id.replace(/_\d$/, ''), casas: casasDa(p) }));
    const desvios = await ana.evaluate((lista) => {
      const centro = (e: Element) => { const q = e.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2] as const; };
      const imagens = [...document.querySelectorAll<HTMLImageElement>('.posicionar .peca')].map((e) => ({ url: e.src, em: centro(e) }));
      return lista.map(({ tipo, casas }) => {
        const pontos = casas.map((i) => centro(document.querySelector(`.casa[data-i="${i}"]`)!));
        const meio = [0, 1].map((k) => pontos.reduce((s, p) => s + p[k as 0 | 1], 0) / pontos.length);
        return Math.min(...imagens.filter((x) => x.url.includes(`/${tipo}-`)).map((x) => Math.hypot(x.em[0] - meio[0]!, x.em[1] - meio[1]!)));
      });
    }, pecas);
    expect(Math.max(...desvios)).toBeLessThan(3);
  });
}

test('T-60: escolher e clicar em casa livre move; clicar de novo na peça gira', async ({ browser }) => {
  const ana = await naTela(browser);
  const antes = await frota(ana);
  const corveta = antes.find((p) => p.id === 'corveta')!;
  // Uma área livre de 3x3, longe de tudo, para o movimento e o giro caberem.
  const ocupadas = new Set(antes.flatMap(casasDa));
  const livre = Array.from({ length: 196 }, (_, i) => ({ l: Math.floor(i / 14), c: i % 14 })).find(
    ({ l, c }) => l > 1 && c > 1 && l < 12 && c < 12 && [-1, 0, 1, 2].every((a) => [-1, 0, 1, 2].every((b) => !ocupadas.has((l + a) * 14 + c + b))),
  );
  test.skip(!livre, 'esta frota sorteada não deixou uma área livre');
  const meio = (l: number, c: number) => ana.locator(`.casa[data-i="${l * 14 + c}"]`);
  await meio(corveta.l, corveta.c).focus();
  await ana.keyboard.press('Enter');
  await expect(ana.getByText('Corveta: arraste')).toBeVisible();
  const q = (await meio(livre!.l, livre!.c).boundingBox())!;
  await ana.mouse.click(q.x + q.width / 2, q.y + q.height / 2);
  expect(await aPeca(ana, 'corveta')).toMatchObject({ l: livre!.l, c: livre!.c, o: corveta.o });
  await ana.mouse.click(q.x + q.width / 2, q.y + q.height / 2);
  await expect.poll(async () => (await aPeca(ana, 'corveta')).o).not.toBe(corveta.o);
});
