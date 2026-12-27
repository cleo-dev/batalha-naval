import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { atirar, casa, comecar, criar, daVez, entrar, passar, posicionando } from './apoio';

const CELULAR = { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true };

async function semProblemas(p: Page, onde: string): Promise<void> {
  const { violations } = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(violations.map((v) => `${onde}: ${v.id} em ${v.nodes.slice(0, 3).map((n) => `${n.target} (${n.failureSummary?.split('\n')[1]?.trim()})`).join(' | ')}`)).toEqual([]);
}

for (const [nome, opcoes] of [['computador', {}], ['celular', CELULAR]] as const) {
  test(`T-57: todas as telas passam na verificação de acessibilidade (${nome})`, async ({ browser }) => {
    const inicio = await (await browser.newContext(opcoes)).newPage();
    await inicio.goto('./');
    await semProblemas(inicio, 'início');
    await inicio.getByRole('button', { name: 'Como jogar' }).click();
    await expect(inicio.getByRole('dialog', { name: 'Como jogar' })).toBeVisible();
    await semProblemas(inicio, 'ajuda');

    const { pagina: ana, link } = await criar(browser, 'Ana', opcoes);
    await semProblemas(ana, 'espera');
    const bia = await entrar(browser, link, 'Bia', opcoes);
    await posicionando(ana);
    await semProblemas(ana, 'posicionamento');
    for (const p of [ana, bia]) await p.getByRole('button', { name: 'Estou pronto' }).click();
    await expect(ana.getByRole('heading', { name: /^(Sua vez|Vez de Bia)$/ })).toBeVisible();
    await semProblemas(ana, 'batalha');
    await semProblemas(bia, 'batalha do outro lado');
    await ana.getByRole('button', { name: 'Desistir' }).click();
    await ana.getByRole('button', { name: 'Desistir mesmo?' }).click();
    await expect(bia.getByRole('heading', { name: 'Vitória' })).toBeVisible();
    await semProblemas(bia, 'fim');
    if (nome === 'celular') expect(await bia.evaluate(() => scrollY)).toBe(0);
  });
}

test('T-64: os capitães escolhidos aparecem dos dois lados e são lembrados', async ({ browser }) => {
  const ana = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  await ana.goto('./');
  await ana.getByRole('radio', { name: 'Olho Só' }).check();
  await ana.getByLabel('Seu nome').fill('Ana');
  await ana.getByRole('button', { name: 'Criar partida' }).click();
  const bia = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  await bia.goto(await ana.getByLabel('Link de convite').inputValue());
  await bia.getByRole('radio', { name: 'Neblina' }).check();
  await bia.getByLabel('Seu nome').fill('Bia');
  await bia.getByRole('button', { name: 'Entrar na partida' }).click();
  for (const p of [ana, bia]) await p.getByRole('button', { name: 'Estou pronto' }).click();
  const duelo = (p: Page) => p.locator('.duelo img').evaluateAll((x) => x.map((i) => /capitao-(\d)/.exec((i as HTMLImageElement).src)![1]));
  await expect.poll(() => duelo(ana)).toEqual(['4', '5']);
  await expect.poll(() => duelo(bia)).toEqual(['5', '4']);
  await ana.reload();
  await expect.poll(() => duelo(ana)).toEqual(['4', '5']);
});

test('T-65: um clique pula a animação e mostra o resultado', async ({ browser }) => {
  const [ana] = await comecar(browser, { reducedMotion: 'no-preference' });
  for (const nome of ['D7', 'E9', 'J3']) await casa(ana, 'Tabuleiro inimigo', nome).click();
  await atirar(ana);
  await expect(ana.getByRole('status')).toHaveText('Tiros no ar…');
  await ana.getByRole('heading', { name: 'Vez de' }).click();
  await expect(ana.locator('canvas.disparos')).toHaveCount(0, { timeout: 300 });
  await expect(ana.getByRole('status')).toHaveText(/D7 (água|acerto)/, { timeout: 300 });
});

test('T-66: segurar o dedo abre a lupa, e soltar escolhe a casa do centro', async ({ browser }) => {
  const [ana] = await comecar(browser, CELULAR);
  await casa(ana, 'Tabuleiro inimigo', 'D7').scrollIntoViewIfNeeded();
  const centro = async (nome: string) => {
    const q = (await casa(ana, 'Tabuleiro inimigo', nome).boundingBox())!;
    return { x: q.x + q.width / 2, y: q.y + q.height / 2 };
  };
  const dedo = await ana.context().newCDPSession(ana);
  const toque = (type: string, ...touchPoints: { x: number; y: number }[]) => dedo.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints });
  await toque('touchStart', await centro('D7'));
  await expect(ana.locator('.lupa b')).toHaveText('D7');
  await toque('touchMove', await centro('F9'));
  await expect(ana.locator('.lupa b')).toHaveText('F9');
  await toque('touchEnd');
  await expect(ana.locator('.lupa')).toHaveCount(0);
  await ana.getByRole('button', { name: 'Fixar F9' }).tap();
  await expect(casa(ana, 'Tabuleiro inimigo', 'F9')).toHaveAccessibleName(/na mira/);
});

test('T-67: os sons tocam depois de um gesto, e o mudo vale e é lembrado', async ({ browser }) => {
  const [ana, bia] = await comecar(browser);
  // Mede o que sai de verdade, no último ponto antes do alto-falante.
  const pico = (p: Page, ms: number) =>
    p.evaluate(async (espera) => {
      const { ouvido } = window as unknown as { ouvido: AnalyserNode };
      const dados = new Float32Array(ouvido.fftSize);
      let maior = 0;
      for (const fim = performance.now() + espera; performance.now() < fim; await new Promise((r) => setTimeout(r, 15))) {
        ouvido.getFloatTimeDomainData(dados);
        maior = Math.max(maior, ...dados.map(Math.abs));
      }
      return maior;
    }, ms);
  await ana.addInitScript(() => {
    const ligar = AudioNode.prototype.connect as (this: AudioNode, para: AudioNode) => AudioNode;
    AudioNode.prototype.connect = function (this: AudioNode, para: AudioNode) {
      if (para instanceof AudioDestinationNode && !(this instanceof AnalyserNode)) {
        const ouvido = new AnalyserNode(this.context, { fftSize: 2048 });
        (window as unknown as { ouvido: AnalyserNode }).ouvido = ouvido;
        ligar.call(this, ouvido);
        return ligar.call(ouvido, para);
      }
      return ligar.call(this, para);
    } as typeof AudioNode.prototype.connect;
  });
  await ana.reload();
  await daVez(ana);
  await casa(ana, 'Tabuleiro inimigo', 'D7').click();
  const mar = await pico(ana, 300);
  await atirar(ana);
  const tiro = await pico(ana, 1_200);
  expect(tiro).toBeGreaterThan(0.05);
  expect(tiro).toBeGreaterThan(mar);
  expect(tiro).toBeLessThanOrEqual(1);

  await ana.getByRole('button', { name: 'Som ligado' }).click();
  await ana.waitForTimeout(400);
  expect(await pico(ana, 300)).toBeLessThan(0.001);
  await passar(bia);
  await ana.reload();
  await expect(ana.getByRole('button', { name: 'Som desligado' })).toBeVisible();
});

test('T-68: o tracejado aparece ao mirar e o tiro voa mesmo com as animações do sistema desligadas', async ({ browser }) => {
  const [ana] = await comecar(browser);
  await expect(ana.locator('canvas.trajetos')).toHaveCount(1);
  /** Pontos pintados de laranja ou petróleo na faixa entre o tabuleiro e os cartões. */
  const pintados = () =>
    ana.evaluate(() => {
      const tela = document.querySelector<HTMLCanvasElement>('canvas.trajetos')!;
      const { data } = tela.getContext('2d')!.getImageData(0, 0, tela.width, tela.height);
      let n = 0;
      for (let p = 3; p < data.length; p += 4) if (data[p]! > 100) n++;
      return n;
    });
  await ana.mouse.move(5, 5);
  await expect.poll(pintados).toBe(0);
  await casa(ana, 'Tabuleiro inimigo', 'F6').hover();
  await expect.poll(pintados).toBeGreaterThan(800);
  const previa = await pintados();
  for (const nome of ['F6', 'C11', 'K3']) await casa(ana, 'Tabuleiro inimigo', nome).click();
  await expect.poll(pintados).toBeGreaterThan(previa * 1.8);

  // A escolha do jogo vale mais que a do sistema, que aqui pede menos movimento.
  await ana.getByRole('button', { name: 'Como jogar' }).click();
  await ana.getByRole('button', { name: 'Animação dos tiros desligada' }).click();
  await ana.getByRole('button', { name: 'Fechar' }).click();
  expect(await ana.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
  await atirar(ana);
  await expect(ana.locator('canvas.disparos')).toBeVisible();
  await expect(ana.getByRole('status')).toHaveText('Tiros no ar…');
  await expect(ana.getByRole('status')).toHaveText(/F6 (água|acerto)/);
});
