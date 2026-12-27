import { expect, test } from '@playwright/test';
import { criar, entrar, posicionando } from './apoio';

// Páginas esquecidas abertas seguem animando e roubam a máquina dos testes seguintes.
test.afterEach(({ browser }) => Promise.all(browser.contexts().map((c) => c.close())).then(() => {}));

test('T-46: um terceiro jogador é recusado e não derruba a partida', async ({ browser }) => {
  const { pagina: ana, link } = await criar(browser);
  const bia = await entrar(browser, link);
  await posicionando(bia);
  const caio = await entrar(browser, link, 'Caio');
  await expect(caio.getByText('A sala já tem dois jogadores.')).toBeVisible();
  await bia.getByRole('button', { name: 'Estou pronto' }).click();
  await expect(ana.getByText('Bia já terminou.')).toBeVisible();
});

test('T-45: nome com HTML aparece como texto', async ({ browser }) => {
  const { link } = await criar(browser, '<b>Ana</b>');
  const bia = await entrar(browser, link);
  await posicionando(bia);
  await bia.getByRole('button', { name: 'Estou pronto' }).click();
  await expect(bia.getByText('Esperando <b>Ana</b>.')).toBeVisible();
});

test('convidado entra sozinho quando o anfitrião volta à página', async ({ browser }) => {
  const { pagina: ana, link } = await criar(browser);
  await ana.goto('about:blank');
  const bia = await entrar(browser, link);
  await expect(bia.getByRole('heading', { name: 'Quem convidou não está na sala' })).toBeVisible();
  await ana.goto(link);
  await posicionando(ana);
  await posicionando(bia);
});

test('a mesma sala em duas abas do mesmo navegador: a segunda espera a primeira fechar', async ({ browser }) => {
  const { pagina: ana, link } = await criar(browser);
  const outra = await ana.context().newPage();
  await outra.goto(link);
  await expect(outra.getByRole('heading', { name: 'Esta sala já está aberta' })).toBeVisible();
  await ana.close();
  await expect(outra.getByRole('heading', { name: 'Esperando seu amigo' })).toBeVisible();
});

test('sem nome não entra, e a tela cabe em 360 px', async ({ browser }) => {
  const pagina = await (await browser.newContext({ viewport: { width: 360, height: 640 } })).newPage();
  await pagina.goto('./');
  await pagina.getByRole('button', { name: 'Criar partida' }).click();
  await expect(pagina.getByRole('alert')).toHaveText('Escreva como você quer ser chamado.');
  await pagina.getByLabel('Seu nome').fill('Ana');
  await pagina.getByRole('button', { name: 'Criar partida' }).click();
  await expect(pagina.getByRole('heading', { name: 'Esperando seu amigo' })).toBeVisible();
  expect(await pagina.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
