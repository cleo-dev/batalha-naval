// Todos os números do jogo. Os códigos (R-xx) estão em docs/01-regras.md.

export const LADO = 14; // R-01
export const TOTAL_CASAS = LADO * LADO;

/** R-02, já na ordem em que os navios atiram (R-12). */
export const NAVIOS = ['porta_avioes', 'cruzador', 'destroyer', 'fragata', 'submarino', 'corveta'] as const;
export const BOIAS = ['boia_1', 'boia_2', 'boia_3'] as const;

export type NavioId = (typeof NAVIOS)[number];
export type PecaId = NavioId | (typeof BOIAS)[number];

export const TAMANHOS: Record<PecaId, readonly [largura: number, comprimento: number]> = {
  porta_avioes: [2, 6],
  cruzador: [1, 5],
  destroyer: [1, 4],
  fragata: [1, 3],
  submarino: [1, 3],
  corveta: [1, 2],
  boia_1: [1, 1],
  boia_2: [1, 1],
  boia_3: [1, 1],
};

export const NOMES: Record<PecaId, string> = {
  porta_avioes: 'Porta-Aviões',
  cruzador: 'Cruzador',
  destroyer: 'Destroyer',
  fragata: 'Fragata',
  submarino: 'Submarino',
  corveta: 'Corveta',
  boia_1: 'Boia 1',
  boia_2: 'Boia 2',
  boia_3: 'Boia 3',
};

export const TEMPO_POSICIONAR = 90_000; // R-05
export const TEMPO_TURNO = 60_000; // R-11
export const LIMITE_TURNO_1 = 3; // R-08
export const VAZIOS_PARA_ENCERRAR = 3; // R-44
export const AUSENCIA_MAXIMA = 180_000; // R-45

// Energia
export const ENERGIA_MAXIMA = 1000; // R-18
export const BONUS_ESPERA = 75; // R-19
export const BONUS_PRIMEIRO_ACERTO = 200; // R-20
export const BONUS_ACERTO = 75; // R-20
export const BONUS_AGUA_PERTO = 20; // R-23
export const CHANCE_FOGUETE = 0.3; // R-36
export const TIROS_DO_ESCUDO = 5; // R-40

export type EspecialId =
  | 'bombardeio'
  | 'pulso'
  | 'artilharia'
  | 'artilharia_pesada'
  | 'cargas'
  | 'radar'
  | 'foguetes'
  | 'missil'
  | 'torpedo'
  | 'sonar'
  | 'escudo'
  | 'satelite';
export type Acao = 'padrao' | EspecialId;

/** casa: uma casa do rival. faixa: casa e giro. linha: linha e sentido. proprio: casa do próprio campo. */
export type TipoDeMira = 'casa' | 'faixa' | 'linha' | 'proprio' | 'nenhum';
export type Especial = { navio: NavioId; nome: string; custo: number; mira: TipoDeMira; resumo: string };

/** Seção 7 das regras. */
export const ESPECIAIS: Record<EspecialId, Especial> = {
  bombardeio: { navio: 'porta_avioes', nome: 'Bombardeio Linear', custo: 250, mira: 'faixa', resumo: 'Atinge 8 casas em linha.' },
  pulso: { navio: 'porta_avioes', nome: 'Pulso Eletromagnético', custo: 1000, mira: 'nenhum', resumo: 'O rival perde o próximo turno.' },
  artilharia: { navio: 'cruzador', nome: 'Artilharia', custo: 50, mira: 'casa', resumo: 'Atinge 2x2 casas.' },
  artilharia_pesada: { navio: 'cruzador', nome: 'Artilharia Pesada', custo: 500, mira: 'casa', resumo: 'Atinge 3x3 casas.' },
  cargas: { navio: 'destroyer', nome: 'Cargas de Profundidade', custo: 300, mira: 'casa', resumo: 'Área de 37 casas, mas só atinge submarino.' },
  radar: { navio: 'destroyer', nome: 'Radar', custo: 1000, mira: 'casa', resumo: 'Mostra casas ocupadas em 37 casas. Não vê submarino.' },
  foguetes: { navio: 'fragata', nome: 'Foguetes', custo: 400, mira: 'casa', resumo: 'Área de 37 casas; cada uma tem 30% de chance.' },
  missil: { navio: 'fragata', nome: 'Míssil Balístico', custo: 750, mira: 'casa', resumo: 'Atinge 21 casas, mas revela onde está sua Fragata.' },
  torpedo: { navio: 'submarino', nome: 'Torpedo', custo: 400, mira: 'linha', resumo: 'Corre em linha reta e explode em 3x3 no primeiro navio.' },
  sonar: { navio: 'submarino', nome: 'Sonar', custo: 800, mira: 'casa', resumo: 'Mostra casas ocupadas em 21 casas, até submarino.' },
  escudo: { navio: 'corveta', nome: 'Escudo', custo: 600, mira: 'proprio', resumo: 'Protege 3x3 do seu campo e absorve 5 tiros.' },
  satelite: { navio: 'corveta', nome: 'Satélite Espião', custo: 900, mira: 'casa', resumo: 'Revela as peças em 21 casas, menos submarino.' },
};
export const ACOES = ['padrao', ...(Object.keys(ESPECIAIS) as EspecialId[])] as const;

export const custoDe = (acao: Acao): number => (acao === 'padrao' ? 0 : ESPECIAIS[acao].custo);
export const especiaisDe = (navio: NavioId): EspecialId[] =>
  (Object.keys(ESPECIAIS) as EspecialId[]).filter((id) => ESPECIAIS[id].navio === navio);
