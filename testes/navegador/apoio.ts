import { expect, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';
import type { Salvo } from '../../src/partida/partida';
import { casasDa, ehNavio, nomeDaCasa, casaDe } from '../../src/regras/pecas';

type Opcoes = BrowserContextOptions;

async function abrir(browser: Browser, endereco: string, opcoes: Opcoes = {}): Promise<Page> {
  const contexto = await browser.newContext({ reducedMotion: 'reduce', ...opcoes });
  // Sem os tiros no ar, os testes andam; os que tratam da animação pedem 'no-preference'.
  if (opcoes.reducedMotion !== 'no-preference') await contexto.addInitScript(() => localStorage.setItem('batalha-naval:animacao', localStorage.getItem('batalha-naval:animacao') ?? 'nao'));
  const pagina = await contexto.newPage();
  await pagina.goto(endereco);
  return pagina;
}

export async function criar(browser: Browser, nome = 'Ana', opcoes?: Opcoes): Promise<{ pagina: Page; link: string }> {
  const pagina = await abrir(browser, './', opcoes);
  await pagina.getByLabel('Seu nome').fill(nome);
  await pagina.getByRole('button', { name: 'Criar partida' }).click();
  await expect(pagina.getByRole('heading', { name: 'Esperando seu amigo' })).toBeVisible();
  return { pagina, link: await pagina.getByLabel('Link de convite').inputValue() };
}

export async function entrar(browser: Browser, link: string, nome = 'Bia', opcoes?: Opcoes): Promise<Page> {
  const pagina = await abrir(browser, link, opcoes);
  await pagina.getByLabel('Seu nome').fill(nome);
  await pagina.getByRole('button', { name: 'Entrar na partida' }).click();
  return pagina;
}

export const posicionando = (p: Page) => expect(p.getByRole('heading', { name: 'Posicione a frota' })).toBeVisible();
export const daVez = (p: Page) => expect(p.getByRole('heading', { name: 'Sua vez' })).toBeVisible();

/** Cria a sala, posiciona e devolve as páginas na ordem: quem começa, quem espera. */
export async function comecar(browser: Browser, opcoes?: Opcoes): Promise<[Page, Page]> {
  const { pagina: ana, link } = await criar(browser, 'Ana', opcoes);
  const bia = await entrar(browser, link, 'Bia', opcoes);
  for (const p of [ana, bia]) {
    await posicionando(p);
    await p.getByRole('button', { name: 'Estou pronto' }).click();
  }
  await expect(ana.getByRole('heading', { name: /^(Sua vez|Vez de Bia)$/ })).toBeVisible();
  const anaComeca = await ana.getByRole('heading', { name: 'Sua vez' }).isVisible();
  return anaComeca ? [ana, bia] : [bia, ana];
}

export const salvo = (p: Page): Promise<Salvo> =>
  p.evaluate(() => {
    const chave = Object.keys(localStorage).find((k) => k.startsWith('batalha-naval:partida:'))!;
    return JSON.parse(localStorage.getItem(chave)!);
  });

/** Casas dos navios de um jogador: o teste espia para vencer depressa. */
export async function casasDosNavios(p: Page): Promise<string[]> {
  const { segredos } = await salvo(p);
  return segredos.at(-1)!.frota.filter((x) => ehNavio(x.id)).flatMap(casasDa).map((i) => nomeDaCasa(casaDe(i)));
}

export const casa = (p: Page, tabuleiro: string, nome: string) =>
  p.getByRole('grid', { name: tabuleiro }).getByRole('gridcell', { name: new RegExp(`^${nome}(,|$)`) });

export const atirar = (p: Page) => p.getByRole('button', { name: /^Atirar/ }).click();

export async function passar(p: Page): Promise<void> {
  await daVez(p);
  await p.getByRole('button', { name: 'Passar a vez' }).click();
  await p.getByRole('button', { name: 'Passar mesmo?' }).click();
}

/** Quem começa acerta tudo; o outro só passa a vez. */
export async function jogarAteOFim(vence: Page, perde: Page): Promise<void> {
  const alvos = await casasDosNavios(perde);
  while (alvos.length) {
    await daVez(vence);
    for (const nome of alvos.splice(0, 6)) await casa(vence, 'Tabuleiro inimigo', nome).click();
    await atirar(vence);
    if (alvos.length) await passar(perde);
  }
  await expect(vence.getByRole('heading', { name: 'Vitória' })).toBeVisible();
  await expect(perde.getByRole('heading', { name: 'Derrota' })).toBeVisible();
}
