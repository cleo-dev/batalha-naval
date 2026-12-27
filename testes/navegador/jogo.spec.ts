import { expect, test, type Page } from '@playwright/test';
import { casasDa } from '../../src/regras/pecas';
import { atirar, casa, casasDosNavios, comecar, criar, daVez, entrar, jogarAteOFim, passar, posicionando, salvo } from './apoio';

// Páginas esquecidas abertas seguem animando e roubam a máquina dos testes seguintes.
test.afterEach(({ browser }) => Promise.all(browser.contexts().map((c) => c.close())).then(() => {}));

test('T-50: partida completa, conferência e revanche com o outro começando', async ({ browser }) => {
  const [ana, bia] = await comecar(browser);
  await jogarAteOFim(ana, bia);
  for (const p of [ana, bia]) await expect(p.getByText('Partida conferida')).toBeVisible();

  await ana.getByRole('button', { name: 'Pedir revanche' }).click();
  await bia.getByRole('button', { name: 'Aceitar revanche' }).click();
  for (const p of [ana, bia]) {
    await posicionando(p);
    await p.getByRole('button', { name: 'Estou pronto' }).click();
  }
  await daVez(bia);
});

test('T-51: recarregar as duas páginas no meio da partida mantém turno, tiros e miras', async ({ browser }) => {
  const [ana, bia] = await comecar(browser);
  const [alvo] = await casasDosNavios(bia);
  await casa(ana, 'Tabuleiro inimigo', alvo!).click();
  await ana.reload();
  await daVez(ana);
  await expect(casa(ana, 'Tabuleiro inimigo', alvo!)).toHaveAccessibleName(/na mira/);
  await atirar(ana);
  await daVez(bia);
  await bia.reload();
  await daVez(bia);
  await expect(casa(bia, 'Seu tabuleiro', alvo!)).toHaveAccessibleName(`${alvo}, acerto`);
  await passar(bia);
  await daVez(ana);
});

/** Adianta o prazo guardado e recarrega, sem mexer no relógio da conexão. */
async function esgotarTempo(p: Page): Promise<void> {
  await p.evaluate(() => {
    const chave = Object.keys(localStorage).find((k) => k.startsWith('batalha-naval:partida:'))!;
    const s = JSON.parse(localStorage.getItem(chave)!);
    s.prazo.fim = Date.now() + 500;
    addEventListener('pagehide', () => localStorage.setItem(chave, JSON.stringify(s)));
  });
  await p.reload();
}

test('T-52: o tempo zera e dispara o que foi mirado; sem mira, passa a vez', async ({ browser }) => {
  const [ana, bia] = await comecar(browser);
  await casa(ana, 'Tabuleiro inimigo', 'D7').click();
  await esgotarTempo(ana);
  await daVez(bia);
  await expect(casa(bia, 'Seu tabuleiro', 'D7')).toHaveAccessibleName(/^D7, (água|acerto)$/);
  await esgotarTempo(bia);
  await daVez(ana);
  await expect(ana.getByRole('status')).toHaveText(/^(Ana|Bia): o tempo acabou sem mira\.$/);
});

test('T-53: posiciona, gira, mira e atira só pelo teclado', async ({ browser }) => {
  const { pagina: ana, link } = await criar(browser);
  const bia = await entrar(browser, link);
  await posicionando(ana);
  const corveta = async () => (await salvo(ana)).rascunho.find((p) => p.id === 'corveta')!;
  const letra = (l: number) => String.fromCharCode(65 + l);
  let antes = await corveta();
  for (let vez = 0; vez < 5; vez++) {
    antes = await corveta();
    await casa(ana, 'Seu tabuleiro', `${letra(antes.l)}${antes.c + 1}`).focus();
    await ana.keyboard.press('Enter');
    await expect(ana.getByText('Corveta: arraste')).toBeVisible();
    await ana.keyboard.press('r');
    if ((await corveta()).o !== antes.o) break;
    await ana.getByRole('button', { name: 'Sortear de novo' }).press('Enter'); // cercada: tenta outra frota
  }
  const depois = await corveta();
  expect(depois.o).not.toBe(antes.o);

  for (const p of [ana, bia]) await p.getByRole('button', { name: 'Estou pronto' }).press('Enter');
  await expect(ana.getByRole('heading', { name: /^(Sua vez|Vez de Bia)$/ })).toBeVisible();
  if (await bia.getByRole('heading', { name: 'Sua vez' }).isVisible()) await passar(bia);
  await daVez(ana);
  await ana.keyboard.press('6');
  await expect(ana.getByRole('button', { name: /Corveta/ })).toHaveAttribute('aria-pressed', 'true');
  await casa(ana, 'Tabuleiro inimigo', 'A1').focus();
  await ana.keyboard.press('ArrowRight');
  await ana.keyboard.press('ArrowDown');
  await ana.keyboard.press('Enter');
  await expect(casa(ana, 'Tabuleiro inimigo', 'B2')).toHaveAccessibleName('B2, na mira do navio 6');
  await ana.keyboard.press('Control+Enter');
  await daVez(bia);
});

test('T-54: no celular, toca, ajusta com as setas, fixa e atira', async ({ browser }) => {
  const [ana, bia] = await comecar(browser, { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  expect((await ana.getByRole('button', { name: /Tiro comum/ }).boundingBox())!.height).toBeGreaterThan(60);
  await casa(ana, 'Tabuleiro inimigo', 'D7').tap();
  await ana.getByRole('button', { name: 'Direita' }).tap();
  await ana.getByRole('button', { name: 'Fixar D8' }).tap();
  await expect(casa(ana, 'Tabuleiro inimigo', 'D8')).toHaveAccessibleName(/na mira/);
  expect(await ana.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await atirar(ana);
  await daVez(bia);
});

test('arrasta uma peça, desfaz uma mira e desiste com confirmação', async ({ browser }) => {
  const { pagina: ana, link } = await criar(browser);
  const bia = await entrar(browser, link);
  await posicionando(ana);
  const { rascunho } = await salvo(ana);
  const boia = rascunho.find((p) => p.id === 'boia_1')!;
  const nome = (l: number, c: number) => `${String.fromCharCode(65 + l)}${c + 1}`;
  const ocupadas = new Set(rascunho.flatMap(casasDa));
  const livre = Array.from({ length: 196 }, (_, i) => i).find((i) => !ocupadas.has(i))!;
  await casa(ana, 'Seu tabuleiro', nome(boia.l, boia.c)).dragTo(casa(ana, 'Seu tabuleiro', nome(Math.floor(livre / 14), livre % 14)));
  expect((await salvo(ana)).rascunho.find((p) => p.id === 'boia_1')).toMatchObject({ l: Math.floor(livre / 14), c: livre % 14 });

  for (const p of [ana, bia]) await p.getByRole('button', { name: 'Estou pronto' }).click();
  await expect(ana.getByRole('heading', { name: /^(Sua vez|Vez de Bia)$/ })).toBeVisible();
  if (await bia.getByRole('heading', { name: 'Sua vez' }).isVisible()) await passar(bia);
  await daVez(ana);
  await casa(ana, 'Tabuleiro inimigo', 'C3').click();
  await casa(ana, 'Tabuleiro inimigo', 'C3').click();
  await expect(casa(ana, 'Tabuleiro inimigo', 'C3')).toHaveAccessibleName('C3');
  await ana.getByRole('button', { name: 'Desistir' }).click();
  await ana.getByRole('button', { name: 'Desistir mesmo?' }).click();
  await expect(ana.getByRole('heading', { name: 'Derrota' })).toBeVisible();
  await expect(bia.getByText('Ana desistiu.')).toBeVisible();
});

test('T-55: com animação, o resultado só aparece quando o tiro cai', async ({ browser }) => {
  const [ana, bia] = await comecar(browser, { reducedMotion: 'no-preference' });
  await casa(ana, 'Tabuleiro inimigo', 'D7').click();
  await atirar(ana);
  await expect(ana.locator('canvas.disparos')).toBeVisible();
  await expect(ana.getByRole('status')).toHaveText('Tiros no ar…');
  for (const p of [ana, bia]) {
    await expect(p.getByRole('status')).toHaveText(/D7 (água|acerto)\./);
    await expect(p.locator('canvas.disparos')).toHaveCount(0);
  }
});
