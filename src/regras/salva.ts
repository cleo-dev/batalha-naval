import { areaDe, explosao, SENTIDOS, type Giro, type Sentido } from './areas';
import {
  CHANCE_FOGUETE,
  custoDe,
  ESPECIAIS,
  LIMITE_TURNO_1,
  NAVIOS,
  TIROS_DO_ESCUDO,
  TOTAL_CASAS,
  type Acao,
  type NavioId,
} from './constantes';
import type { Energia } from './energia';
import { cabe, casaDe, casasDa, dentro, ehNavio, indice, vizinhas, type Casa, type Peca } from './pecas';

/**
 * `casa` é null no Pulso e no Escudo, que não miram o rival. O Escudo leva só o lacre da posição;
 * o Míssil entrega onde está a Fragata.
 */
export type Ordem = { navio: NavioId; acao: Acao; casa: Casa | null; giro?: Giro; fragata?: Peca; lacre?: string };
export type Marca = 'agua' | 'acerto';
export type CasaAtingida = Casa & ({ estado: 'agua' | 'escudo' } | { estado: 'acerto'; primeiro: boolean });
export type Efeito = {
  navio: NavioId;
  casas: CasaAtingida[];
  afundados: Peca[];
  detectadas?: Casa[];
  revelados?: Peca[];
  parouEm?: Casa | null;
  escudoQuebrou?: true;
};
export type Resultado = { efeitos: Efeito[]; boias: Casa[]; fim: boolean };

/** O próprio tabuleiro: quem defende conhece tudo. */
export type Defesa = { frota: Peca[]; atingidas: Set<number>; escudo: { casas: number[]; resta: number } | null };
/** O tabuleiro inimigo: só o que os resultados revelaram. */
export type Visao = {
  marcas: (Marca | null)[];
  afundados: Peca[];
  boias: Casa[];
  detectadas: Set<number>;
  /** Casas por onde o torpedo passou sem achar navio. */
  livres: Set<number>;
  revelados: Peca[];
  /** Quantos tiros o escudo do rival ainda absorve; 0 sem escudo. */
  escudo: number;
};
type Acaso = () => number;

export const novaDefesa = (frota: Peca[] = []): Defesa => ({ frota, atingidas: new Set(), escudo: null });
export const novaVisao = (): Visao => ({
  marcas: Array(TOTAL_CASAS).fill(null),
  afundados: [],
  boias: [],
  detectadas: new Set(),
  livres: new Set(),
  revelados: [],
  escudo: 0,
});

const afundou = (peca: Peca, atingidas: ReadonlySet<number>): boolean =>
  casasDa(peca).every((i) => atingidas.has(i));
const copiar = ({ id, l, c, o }: Peca): Peca => ({ id, l, c, o });

export function naviosVivos({ frota, atingidas }: Pick<Defesa, 'frota' | 'atingidas'>): NavioId[] {
  return NAVIOS.filter((id) => frota.some((p) => p.id === id && !afundou(p, atingidas)));
}

/** R-12: do maior para o menor. */
export function ordenar(ordens: readonly Ordem[]): Ordem[] {
  return [...ordens].sort((a, b) => NAVIOS.indexOf(a.navio) - NAVIOS.indexOf(b.navio));
}

/** O especial é do navio e veio com o tipo de alvo certo? */
export function ordemBemFormada({ navio, acao, casa, giro, fragata, lacre }: Ordem): boolean {
  const { navio: dono, mira } = acao === 'padrao' ? { navio, mira: 'casa' as const } : ESPECIAIS[acao];
  if (dono !== navio) return false;
  if ((acao === 'missil') !== !!fragata || (fragata && (fragata.id !== 'fragata' || !cabe(fragata)))) return false;
  if ((acao === 'escudo') !== !!lacre) return false;
  if (mira === 'faixa' ? giro !== 'h' && giro !== 'v' : mira === 'linha' ? !SENTIDOS.includes(giro as Sentido) : giro) return false;
  return mira === 'nenhum' || mira === 'proprio' ? casa === null : !!casa && dentro(casa);
}

/** R-08, R-09, R-15 e R-18. A energia do rival não é conhecida: fica para a conferência final. */
export function ordensValidas(
  ordens: readonly Ordem[],
  turno: number,
  vivos: readonly NavioId[],
  jaAtingida: (i: number) => boolean,
  energia: Energia | null,
): boolean {
  if (turno === 1 && ordens.length > LIMITE_TURNO_1) return false;
  if (new Set(ordens.map((o) => o.navio)).size !== ordens.length) return false;
  const comuns = ordens.filter((o) => o.acao === 'padrao' && o.casa).map((o) => indice(o.casa!));
  if (new Set(comuns).size !== comuns.length || comuns.some(jaAtingida)) return false;
  return ordens.every(
    (o) => vivos.includes(o.navio) && ordemBemFormada(o) && (!energia || energia[o.navio] >= custoDe(o.acao)),
  );
}

/** R-40: cabe no tabuleiro sem cobrir a Corveta. Devolve as casas protegidas. */
export function casasDoEscudo(frota: readonly Peca[], casa: Casa): number[] | null {
  const casas = areaDe('escudo', casa);
  const corveta = frota.find((p) => p.id === 'corveta');
  return corveta && casasDa(corveta).some((i) => casas.includes(i)) ? null : casas;
}

export const erguerEscudo = (defesa: Defesa, casas: number[]): void => {
  defesa.escudo = { casas, resta: TIROS_DO_ESCUDO };
};

/** R-17: boia atingida com todas as vizinhas ortogonais também atingidas. */
function boiasIdentificadas({ frota, atingidas }: Defesa): number[] {
  return frota
    .filter((p) => !ehNavio(p.id))
    .map(indice)
    .filter((i) => atingidas.has(i) && vizinhas(i).every((v) => atingidas.has(v)));
}

/** Casas que os Foguetes acertam. Gasta sempre um sorteio por casa, para os dois lados repetirem a conta. */
const sorteadas = (casa: Casa, acaso: Acaso) => areaDe('foguetes', casa).filter(() => acaso() < CHANCE_FOGUETE);

/** Quem defende resolve a salva. Altera `defesa`. */
export function resolver(defesa: Defesa, ordens: readonly Ordem[], acaso: Acaso): Resultado {
  const antes = new Set(boiasIdentificadas(defesa));
  const efeitos = ordenar(ordens).map((ordem) => resolverOrdem(defesa, ordem, acaso));
  const boias = boiasIdentificadas(defesa)
    .filter((i) => !antes.has(i))
    .sort((a, b) => a - b)
    .map(casaDe);
  return { efeitos, boias, fim: naviosVivos(defesa).length === 0 };
}

function resolverOrdem(defesa: Defesa, { navio, acao, casa, giro }: Ordem, acaso: Acaso): Efeito {
  const { frota, atingidas } = defesa;
  const efeito: Efeito = { navio, casas: [], afundados: [] };
  if (!casa) return efeito;
  const pecaEm = (i: number) => frota.find((p) => casasDa(p).includes(i));

  const atingir = (i: number, furaEscudo = false) => {
    if (atingidas.has(i)) return;
    const { l, c } = casaDe(i);
    if (!furaEscudo && defesa.escudo?.casas.includes(i)) {
      efeito.casas.push({ l, c, estado: 'escudo' });
      defesa.escudo.resta -= 1;
      if (!defesa.escudo.resta) {
        defesa.escudo = null;
        efeito.escudoQuebrou = true;
      }
      return;
    }
    const peca = pecaEm(i);
    const primeiro = !!peca && !casasDa(peca).some((k) => atingidas.has(k));
    atingidas.add(i);
    efeito.casas.push(peca ? { l, c, estado: 'acerto', primeiro } : { l, c, estado: 'agua' });
    if (peca && ehNavio(peca.id) && afundou(peca, atingidas)) efeito.afundados.push(copiar(peca));
  };
  const area = areaDe(acao, casa, giro);

  switch (acao) {
    case 'cargas':
      for (const i of area) if (pecaEm(i)?.id === 'submarino') atingir(i);
      break;
    case 'foguetes':
      for (const i of sorteadas(casa, acaso)) atingir(i);
      break;
    case 'radar':
    case 'sonar':
      efeito.detectadas = area
        .filter((i) => {
          const peca = pecaEm(i);
          return peca && !atingidas.has(i) && (acao === 'sonar' || peca.id !== 'submarino');
        })
        .map(casaDe);
      break;
    case 'satelite':
      efeito.revelados = frota
        .filter((p) => p.id !== 'submarino' && !afundou(p, atingidas) && casasDa(p).some((i) => area.includes(i)))
        .map(copiar);
      break;
    case 'torpedo': {
      const fim = area.find((i) => {
        const peca = pecaEm(i);
        return peca && ehNavio(peca.id) && !afundou(peca, atingidas);
      });
      efeito.parouEm = fim === undefined ? null : casaDe(fim);
      if (fim !== undefined) for (const i of explosao(casaDe(fim))) atingir(i, true);
      break;
    }
    default:
      for (const i of area) atingir(i);
  }
  return efeito;
}

/** Quem ataca registra a resposta. Devolve falso se ela não fizer sentido. */
export function registrar(visao: Visao, ordens: readonly Ordem[], resultado: Resultado, acaso: Acaso): boolean {
  const esperadas = ordenar(ordens);
  if (resultado.efeitos.length !== esperadas.length) return false;
  if (!resultado.efeitos.every((efeito, n) => registrarEfeito(visao, esperadas[n]!, efeito, acaso))) return false;
  for (const boia of resultado.boias) {
    if (!dentro(boia) || visao.marcas[indice(boia)] !== 'acerto') return false;
    visao.boias.push(boia);
  }
  return resultado.fim === (visao.afundados.length === NAVIOS.length); // R-42
}

function registrarEfeito(visao: Visao, { navio, acao, casa, giro }: Ordem, efeito: Efeito, acaso: Acaso): boolean {
  if (efeito.navio !== navio) return false;
  const area = casa ? areaDe(acao, casa, giro) : [];
  const nova = (i: number) => visao.marcas[i] === null;
  const vindas = efeito.casas.map(indice);

  // Campos que só existem em certos especiais
  if ((acao === 'radar' || acao === 'sonar') !== !!efeito.detectadas) return false;
  if ((acao === 'satelite') !== !!efeito.revelados) return false;
  if ((acao === 'torpedo') !== (efeito.parouEm !== undefined)) return false;

  let esperadas: number[];
  if (acao === 'torpedo') {
    const fim = efeito.parouEm ? indice(efeito.parouEm) : null;
    if (fim !== null && !area.includes(fim)) return false;
    const caminho = fim === null ? area : area.slice(0, area.indexOf(fim));
    for (const i of caminho) if (nova(i)) visao.livres.add(i);
    esperadas = efeito.parouEm ? explosao(efeito.parouEm).filter(nova) : [];
  } else if (acao === 'cargas') {
    esperadas = area.filter((i) => nova(i) && vindas.includes(i)); // só responde onde há submarino
    if (efeito.casas.some((c) => c.estado === 'agua')) return false;
  } else if (efeito.detectadas || efeito.revelados) {
    esperadas = [];
  } else {
    esperadas = (acao === 'foguetes' ? sorteadas(casa!, acaso) : area).filter(nova);
  }
  if (JSON.stringify(vindas) !== JSON.stringify(esperadas)) return false;

  for (const [n, atingida] of efeito.casas.entries()) {
    if (atingida.estado === 'escudo') {
      if (acao === 'torpedo' || visao.escudo-- <= 0) return false;
    } else visao.marcas[vindas[n]!] = atingida.estado;
  }
  const absorveu = efeito.casas.some((c) => c.estado === 'escudo');
  if (!!efeito.escudoQuebrou !== (absorveu && visao.escudo === 0)) return false;

  for (const peca of efeito.afundados) {
    if (!ehNavio(peca.id) || !cabe(peca) || visao.afundados.some((p) => p.id === peca.id)) return false;
    const casas = casasDa(peca);
    const ocupadas = new Set(visao.afundados.flatMap(casasDa));
    if (!casas.some((i) => vindas.includes(i))) return false;
    if (casas.some((i) => visao.marcas[i] !== 'acerto' || ocupadas.has(i))) return false;
    visao.afundados.push(peca);
  }
  for (const vista of efeito.detectadas ?? []) {
    if (!area.includes(indice(vista)) || !nova(indice(vista))) return false;
    visao.detectadas.add(indice(vista));
  }
  for (const peca of efeito.revelados ?? []) {
    if (!cabe(peca) || peca.id === 'submarino' || !casasDa(peca).some((i) => area.includes(i))) return false;
    verPeca(visao, peca);
  }
  return true;
}

export function verPeca(visao: Visao, peca: Peca): void {
  if (!visao.revelados.some((p) => p.id === peca.id)) visao.revelados.push(peca);
}

