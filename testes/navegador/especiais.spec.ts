import { expect, test, type Page } from '@playwright/test';
import { areaDe } from '../../src/regras/areas';
import { TOTAL_CASAS, type Acao } from '../../src/regras/constantes';
import { casaDe, nomeDaCasa } from '../../src/regras/pecas';
import { casa, casasDosNavios, comecar, daVez, passar, salvo } from './apoio';

// Páginas esquecidas abertas seguem animando e roubam a máquina dos testes seguintes.
test.afterEach(({ browser }) => Promise.all(browser.contexts().map((c) => c.close())).then(() => {}));

const usar = async (p: Page, navio: string, especial: RegExp, alvo?: string, tabuleiro = 'Tabuleiro inimigo') => {
  await p.getByRole('button', { name: new RegExp(`^\\d ${navio}`) }).click();
  await p.getByRole('button', { name: especial }).click();
  if (alvo) await casa(p, tabuleiro, alvo).click();
};

/** A casa em que o especial menos acerta: ninguém pode afundar antes de usar o seu. */
function longe(acao: Acao, navios: string[]): string {
  const acertos = (i: number) => areaDe(acao, casaDe(i), 'v').filter((k) => navios.includes(nomeDaCasa(casaDe(k)))).length;
  const casas = Array.from({ length: TOTAL_CASAS }, (_, i) => i).sort((a, b) => acertos(a) - acertos(b));
  return nomeDaCasa(casaDe(casas[0]!));
}

test('T-56: os 12 especiais em uma partida real, com a conferência certa no fim', async ({ browser }) => {
  test.setTimeout(100_000); // mais de 30 turnos: no GitHub, sem placa de vídeo, passa de 40 s
  const [ana, bia] = await comecar(browser);
  // Sem energia, o especial fica desligado.
  await ana.getByRole('button', { name: /^2 Cruzador/ }).click();
  await expect(ana.getByRole('button', { name: /Artilharia 50/ })).toBeDisabled();

  // 14 turnos de espera para cada lado enchem a energia de todos.
  for (let n = 0; n < 15; n++) for (const p of [ana, bia]) await passar(p);
  await daVez(ana);
  await expect(ana.getByRole('button', { name: /^1 Porta-Aviões/ })).toContainText('1000');

  const corveta = (await salvo(ana)).segredos[0]!.frota.find((x) => x.id === 'corveta')!;
  const abrigo = corveta.l > 6 ? 'C5' : 'L5';
  const naviosDeBia = await casasDosNavios(bia);
  const linha = longe('bombardeio', naviosDeBia);
  await usar(ana, 'Porta-Aviões', /Bombardeio Linear/);
  await ana.keyboard.press('r');
  await casa(ana, 'Tabuleiro inimigo', linha).hover();
  await expect(ana.locator('.casa.area')).toHaveCount(8);
  await casa(ana, 'Tabuleiro inimigo', linha).click();
  await usar(ana, 'Cruzador', /Artilharia Pesada/, longe('artilharia_pesada', naviosDeBia));
  await usar(ana, 'Destroyer', /Radar/, 'D10');
  await usar(ana, 'Fragata', /Foguetes/, longe('foguetes', naviosDeBia));
  await usar(ana, 'Submarino', /Sonar/, 'K11');
  await usar(ana, 'Corveta', /Escudo/, abrigo, 'Seu tabuleiro');
  if (process.env.FOTOS) await ana.screenshot({ path: `${process.env.FOTOS}/e1.png` });
  await ana.getByRole('button', { name: 'Atirar 6/6' }).click();

  await daVez(bia);
  await expect(bia.getByText('Escudo inimigo ativo: absorve mais 5')).toBeVisible();
  const alvo = (await casasDosNavios(ana))[0]!;
  await usar(bia, 'Porta-Aviões', /Pulso/);
  await usar(bia, 'Cruzador', /Artilharia 50/, 'A1');
  await usar(bia, 'Destroyer', /Cargas/, 'H8');
  await usar(bia, 'Fragata', /Míssil/, abrigo);
  await usar(bia, 'Submarino', /Torpedo/, alvo);
  await usar(bia, 'Corveta', /Satélite/, alvo);
  await bia.getByRole('button', { name: 'Atirar 6/6' }).click();
  if (process.env.FOTOS) await bia.waitForTimeout(500).then(() => bia.screenshot({ path: `${process.env.FOTOS}/e2.png` }));

  // O Pulso faz o rival perder a vez, e o Míssil entrega a Fragata.
  await expect(bia.getByRole('status')).toContainText('Pulso Eletromagnético: o rival perde a vez.');
  await daVez(bia);
  await expect(ana.getByRole('status')).toContainText('A Fragata está em');
  await passar(bia);
  await daVez(ana);
  if (process.env.FOTOS) await ana.screenshot({ path: `${process.env.FOTOS}/e3.png` });
  await ana.reload();
  await daVez(ana);
  await ana.getByRole('button', { name: 'Desistir' }).click();
  await ana.getByRole('button', { name: 'Desistir mesmo?' }).click();
  for (const p of [ana, bia]) await expect(p.getByText('Partida conferida')).toBeVisible();
});
