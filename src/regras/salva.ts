import { LIMITE_TURNO_1, NAVIOS, type NavioId } from './constantes';
import { cabe, casaDe, casasDa, dentro, ehNavio, indice, vizinhas, type Casa, type Peca } from './pecas';

export type Ordem = { navio: NavioId; acao: 'padrao'; alvo: { tipo: 'casa'; casa: Casa } };
export type Marca = 'agua' | 'acerto';
export type Efeito = { navio: NavioId; casas: (Casa & { estado: Marca })[]; afundados: Peca[] };
export type Resultado = { efeitos: Efeito[]; boias: Casa[]; fim: boolean };

/** O próprio tabuleiro: quem defende conhece tudo. */
export type Defesa = { frota: Peca[]; atingidas: Set<number> };
/** O tabuleiro inimigo: só o que os resultados revelaram. */
export type Visao = { marcas: (Marca | null)[]; afundados: Peca[]; boias: Casa[] };

const afundou = (peca: Peca, atingidas: ReadonlySet<number>): boolean =>
  casasDa(peca).every((i) => atingidas.has(i));

export function naviosVivos({ frota, atingidas }: Defesa): NavioId[] {
  return NAVIOS.filter((id) => frota.some((p) => p.id === id && !afundou(p, atingidas)));
}

/** R-12: do maior para o menor. */
export function ordenar(ordens: readonly Ordem[]): Ordem[] {
  return [...ordens].sort((a, b) => NAVIOS.indexOf(a.navio) - NAVIOS.indexOf(b.navio));
}

/** R-08, R-09 e R-15. */
export function ordensValidas(
  ordens: readonly Ordem[],
  turno: number,
  vivos: readonly NavioId[],
  jaAtingida: (i: number) => boolean,
): boolean {
  if (turno === 1 && ordens.length > LIMITE_TURNO_1) return false;
  if (new Set(ordens.map((o) => o.navio)).size !== ordens.length) return false;
  if (new Set(ordens.map((o) => indice(o.alvo.casa))).size !== ordens.length) return false;
  return ordens.every(
    (o) => vivos.includes(o.navio) && dentro(o.alvo.casa) && !jaAtingida(indice(o.alvo.casa)),
  );
}

/** R-17: boia atingida com todas as vizinhas ortogonais também atingidas. */
function boiasIdentificadas({ frota, atingidas }: Defesa): number[] {
  return frota
    .filter((p) => !ehNavio(p.id))
    .map(indice)
    .filter((i) => atingidas.has(i) && vizinhas(i).every((v) => atingidas.has(v)));
}

/** Quem defende resolve a salva. Altera `defesa.atingidas`. */
export function resolver(defesa: Defesa, ordens: readonly Ordem[]): Resultado {
  const antes = new Set(boiasIdentificadas(defesa));
  const efeitos = ordenar(ordens).map((ordem): Efeito => {
    const { l, c } = ordem.alvo.casa;
    const i = indice({ l, c });
    const peca = defesa.frota.find((p) => casasDa(p).includes(i));
    defesa.atingidas.add(i);
    const naufragio = peca && ehNavio(peca.id) && afundou(peca, defesa.atingidas);
    return {
      navio: ordem.navio,
      casas: [{ l, c, estado: peca ? 'acerto' : 'agua' }],
      afundados: naufragio ? [{ id: peca.id, l: peca.l, c: peca.c, o: peca.o }] : [],
    };
  });
  const boias = boiasIdentificadas(defesa)
    .filter((i) => !antes.has(i))
    .sort((a, b) => a - b)
    .map(casaDe);
  return { efeitos, boias, fim: naviosVivos(defesa).length === 0 };
}

/** Quem ataca registra a resposta. Devolve falso se ela não fizer sentido. */
export function registrar(visao: Visao, ordens: readonly Ordem[], resultado: Resultado): boolean {
  const esperadas = ordenar(ordens);
  if (resultado.efeitos.length !== esperadas.length) return false;

  for (const [n, efeito] of resultado.efeitos.entries()) {
    const ordem = esperadas[n]!;
    const alvo = indice(ordem.alvo.casa);
    const casa = efeito.casas[0];
    if (efeito.navio !== ordem.navio || efeito.casas.length !== 1 || !casa || indice(casa) !== alvo) return false;
    visao.marcas[alvo] = casa.estado;

    if (efeito.afundados.length > 1) return false;
    for (const peca of efeito.afundados) {
      if (!ehNavio(peca.id) || !cabe(peca) || visao.afundados.some((p) => p.id === peca.id)) return false;
      const casas = casasDa(peca);
      const ocupadas = new Set(visao.afundados.flatMap(casasDa));
      if (!casas.includes(alvo) || casas.some((i) => visao.marcas[i] !== 'acerto' || ocupadas.has(i))) return false;
      visao.afundados.push(peca);
    }
  }
  for (const boia of resultado.boias) {
    if (!dentro(boia) || visao.marcas[indice(boia)] !== 'acerto') return false;
    visao.boias.push(boia);
  }
  return resultado.fim === (visao.afundados.length === NAVIOS.length); // R-42
}
