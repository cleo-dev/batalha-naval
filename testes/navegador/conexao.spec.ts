import { expect, test, type Browser, type Page } from '@playwright/test';

async function abrir(browser: Browser, endereco: string): Promise<Page> {
  return (await browser.newContext()).newPage().then(async (pagina) => {
    await pagina.goto(endereco);
    return pagina;
  });
}

async function criar(browser: Browser, nome = 'Ana'): Promise<{ pagina: Page; link: string }> {
  const pagina = await abrir(browser, './');
  await pagina.getByLabel('Seu nome').fill(nome);
  await pagina.getByRole('button', { name: 'Criar partida' }).click();
  await expect(pagina.getByRole('heading', { name: 'Esperando seu amigo' })).toBeVisible();
  return { pagina, link: await pagina.getByLabel('Link de convite').inputValue() };
}

async function entrar(browser: Browser, link: string, nome = 'Bia'): Promise<Page> {
  const pagina = await abrir(browser, link);
  await pagina.getByLabel('Seu nome').fill(nome);
  await pagina.getByRole('button', { name: 'Entrar na partida' }).click();
  return pagina;
}

const conectado = (pagina: Page) => expect(pagina.getByRole('heading', { name: 'Conectados' })).toBeVisible();

async function mandar(de: Page, para: Page, texto: string): Promise<void> {
  await de.getByLabel('Mensagem', { exact: true }).fill(texto);
  await de.getByRole('button', { name: 'Enviar' }).click();
  await expect(para.getByRole('listitem').filter({ hasText: texto })).toHaveCount(1);
}

test('T-50 (parcial): cria a sala, entra pelo link e conversa nos dois sentidos', async ({ browser }) => {
  const { pagina: ana, link } = await criar(browser);
  const bia = await entrar(browser, link);
  await conectado(ana);
  await conectado(bia);
  await expect(ana.locator('[data-teste=rival]')).toHaveText('Bia');
  await mandar(ana, bia, 'água em D7');
  await mandar(bia, ana, 'acerto em C3');
  await expect(ana.getByText(/^\d+ ms$/)).toBeVisible();
});

test('T-51: as duas pontas voltam sozinhas depois de recarregar', async ({ browser }) => {
  const { pagina: ana, link } = await criar(browser);
  const bia = await entrar(browser, link);
  await conectado(ana);

  await bia.reload();
  await conectado(bia);
  await conectado(ana);
  await mandar(ana, bia, 'depois da volta da Bia');

  await ana.reload();
  await conectado(ana);
  await conectado(bia);
  await mandar(bia, ana, 'depois da volta da Ana');
});

test('T-46: um terceiro jogador é recusado e não derruba a partida', async ({ browser }) => {
  const { pagina: ana, link } = await criar(browser);
  const bia = await entrar(browser, link);
  await conectado(bia);
  const caio = await entrar(browser, link, 'Caio');
  await expect(caio.getByText('A sala já tem dois jogadores.')).toBeVisible();
  await mandar(ana, bia, 'seguimos só nós duas');
});

test('T-45: nome e mensagem com HTML aparecem como texto', async ({ browser }) => {
  const { pagina: ana, link } = await criar(browser, '<b>Ana</b>');
  const bia = await entrar(browser, link);
  await conectado(bia);
  await expect(bia.locator('[data-teste=rival]')).toHaveText('<b>Ana</b>');
  await mandar(ana, bia, '<img src=x onerror=alert(1)>');
  await expect(bia.locator('main img, main b')).toHaveCount(0);
});

test('convidado entra sozinho quando o anfitrião volta à página', async ({ browser }) => {
  const { pagina: ana, link } = await criar(browser);
  await ana.goto('about:blank');
  const bia = await entrar(browser, link);
  await expect(bia.getByRole('heading', { name: 'Quem convidou não está na sala' })).toBeVisible();
  await ana.goto(link);
  await conectado(ana);
  await conectado(bia);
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
