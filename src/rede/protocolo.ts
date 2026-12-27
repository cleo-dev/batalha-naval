// Formatos e validação das mensagens. Ver docs/04-multiplayer.md, seção 3.

import { SENTIDOS } from '../regras/areas';
import { ACOES, LADO, NAVIOS, TOTAL_CASAS, type NavioId } from '../regras/constantes';
import { PECAS, type Casa, type Peca } from '../regras/pecas';
import { ordemBemFormada, type CasaAtingida, type Efeito, type Ordem, type Resultado } from '../regras/salva';

export const VERSAO_PROTOCOLO = 4;
export const TAMANHO_MAXIMO = 64 * 1024;
export const NOME_MAXIMO = 20;
export const TOTAL_RETRATOS = 8;

export type MotivoRecusa = 'sala-cheia' | 'versao';
export type MotivoDesistencia = 'desistencia' | 'inatividade' | 'queda';

/** Mensagens de conexão: podem se perder e não são guardadas. */
export type MensagemControle =
  | { tipo: 'ola'; dados: { nome: string; idJogador: string; retrato?: number } }
  | { tipo: 'recusa'; dados: { motivo: MotivoRecusa } }
  | { tipo: 'sinal'; dados: { hora: number; resposta: boolean } }
  | { tipo: 'retomar'; dados: { recebidas: number } };

export type EscudoRevelado = Casa & { turno: number };

/** Mensagens da partida: numeradas, guardadas e reenviadas até chegarem. */
export type MensagemJogo =
  | { tipo: 'lacre'; dados: { frota: string; sorteio: string } }
  | { tipo: 'sorteio'; dados: { numero: string } }
  | { tipo: 'ataque'; dados: { turno: number; porTempo: boolean; numero: string; ordens: Ordem[] } }
  | { tipo: 'resultado'; dados: { turno: number; numero: string } & Resultado }
  | { tipo: 'desistir'; dados: { motivo: MotivoDesistencia } }
  | { tipo: 'revelar'; dados: { frota: Peca[]; sal: string; escudos: EscudoRevelado[] } }
  | { tipo: 'revanche'; dados: Record<string, never> };

export type Mensagem = MensagemControle | MensagemJogo;
export type Envelope = Mensagem & { v: number; seq: number };

export type Leitura =
  | { ok: true; envelope: Envelope }
  | { ok: false; motivo: 'versao' | 'invalida' };

const INVALIDA: Leitura = { ok: false, motivo: 'invalida' };

export function escreverMensagem(mensagem: Mensagem, seq: number): string {
  return JSON.stringify({ v: VERSAO_PROTOCOLO, seq, ...mensagem });
}

/** Tira caracteres de controle e espaços repetidos, e limita o tamanho. */
export function limparTexto(texto: string, maximo: number): string {
  const limpo = texto.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trim();
  return [...limpo].slice(0, maximo).join('').trim();
}

type Objeto = Record<string, unknown>;

function ehObjeto(valor: unknown): valor is Objeto {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function ehContador(valor: unknown, maximo = Number.MAX_SAFE_INTEGER): valor is number {
  return Number.isSafeInteger(valor) && (valor as number) >= 0 && (valor as number) <= maximo;
}

const ehHash = (valor: unknown): valor is string => typeof valor === 'string' && /^[0-9a-f]{64}$/.test(valor);
const umDe = <T extends string>(valor: unknown, opcoes: readonly T[]): valor is T =>
  typeof valor === 'string' && (opcoes as readonly string[]).includes(valor);

/** Lista em que todos os itens são válidos, ou null. */
function lista<T>(valor: unknown, maximo: number, ler: (item: unknown) => T | null): T[] | null {
  if (!Array.isArray(valor) || valor.length > maximo) return null;
  const itens = valor.map(ler);
  return itens.includes(null) ? null : (itens as T[]);
}

/** Tudo o que vem do rival passa por aqui antes de ser usado. */
export function lerMensagem(bruto: unknown): Leitura {
  if (typeof bruto !== 'string' || bruto.length > TAMANHO_MAXIMO) return INVALIDA;

  let valor: unknown;
  try {
    valor = JSON.parse(bruto);
  } catch {
    return INVALIDA;
  }
  if (!ehObjeto(valor) || !ehContador(valor.v)) return INVALIDA;

  // A recusa é lida em qualquer versão, para que o motivo chegue a quem está desatualizado.
  if (valor.v !== VERSAO_PROTOCOLO && valor.tipo !== 'recusa') return { ok: false, motivo: 'versao' };
  if (!ehContador(valor.seq) || !ehObjeto(valor.dados)) return INVALIDA;

  const mensagem = lerDados(valor.tipo, valor.dados);
  return mensagem ? { ok: true, envelope: { v: valor.v, seq: valor.seq, ...mensagem } } : INVALIDA;
}

function lerDados(tipo: unknown, d: Objeto): Mensagem | null {
  switch (tipo) {
    case 'ola': {
      if (typeof d.nome !== 'string' || typeof d.idJogador !== 'string') return null;
      if (!/^[a-z0-9]{16}$/.test(d.idJogador)) return null;
      const nome = limparTexto(d.nome, NOME_MAXIMO);
      // Retrato ausente ou desconhecido não impede a partida: a tela usa o primeiro.
      const retrato = ehContador(d.retrato, TOTAL_RETRATOS - 1) ? { retrato: d.retrato } : {};
      return nome ? { tipo, dados: { nome, idJogador: d.idJogador, ...retrato } } : null;
    }
    case 'recusa':
      return umDe(d.motivo, ['sala-cheia', 'versao']) ? { tipo, dados: { motivo: d.motivo } } : null;
    case 'sinal':
      return ehContador(d.hora) && typeof d.resposta === 'boolean'
        ? { tipo, dados: { hora: d.hora, resposta: d.resposta } }
        : null;
    case 'retomar':
      return ehContador(d.recebidas) ? { tipo, dados: { recebidas: d.recebidas } } : null;
    case 'lacre':
      return ehHash(d.frota) && ehHash(d.sorteio) ? { tipo, dados: { frota: d.frota, sorteio: d.sorteio } } : null;
    case 'sorteio':
      return ehHash(d.numero) ? { tipo, dados: { numero: d.numero } } : null;
    case 'ataque': {
      const ordens = lista(d.ordens, NAVIOS.length, lerOrdem);
      return ordens && ehContador(d.turno) && typeof d.porTempo === 'boolean' && ehHash(d.numero)
        ? { tipo, dados: { turno: d.turno, porTempo: d.porTempo, numero: d.numero, ordens } }
        : null;
    }
    case 'resultado': {
      const efeitos = lista(d.efeitos, NAVIOS.length, lerEfeito);
      const boias = lista(d.boias, 3, lerCasa);
      return efeitos && boias && ehContador(d.turno) && typeof d.fim === 'boolean' && ehHash(d.numero)
        ? { tipo, dados: { turno: d.turno, numero: d.numero, efeitos, boias, fim: d.fim } }
        : null;
    }
    case 'desistir':
      return umDe(d.motivo, ['desistencia', 'inatividade', 'queda']) ? { tipo, dados: { motivo: d.motivo } } : null;
    case 'revelar': {
      const frota = lista(d.frota, PECAS.length, lerPeca);
      const escudos = lista(d.escudos, 200, (item): EscudoRevelado | null => {
        const casa = lerCasa(item);
        return casa && ehObjeto(item) && ehContador(item.turno) ? { turno: item.turno, ...casa } : null;
      });
      return frota && escudos && ehHash(d.sal) ? { tipo, dados: { frota, sal: d.sal, escudos } } : null;
    }
    case 'revanche':
      return { tipo, dados: {} };
    default:
      return null;
  }
}

function lerCasa(valor: unknown): Casa | null {
  if (!ehObjeto(valor) || !ehContador(valor.l, LADO - 1) || !ehContador(valor.c, LADO - 1)) return null;
  return { l: valor.l, c: valor.c };
}

function lerPeca(valor: unknown): Peca | null {
  const casa = lerCasa(valor);
  if (!casa || !ehObjeto(valor) || !umDe(valor.id, PECAS) || !umDe(valor.o, ['h', 'v'])) return null;
  return { id: valor.id, l: casa.l, c: casa.c, o: valor.o };
}

function lerOrdem(valor: unknown): Ordem | null {
  if (!ehObjeto(valor) || !umDe<NavioId>(valor.navio, NAVIOS) || !umDe(valor.acao, ACOES)) return null;
  const ordem: Ordem = { navio: valor.navio, acao: valor.acao, casa: null };
  if (valor.casa !== null && !(ordem.casa = lerCasa(valor.casa))) return null;
  if (valor.giro !== undefined) {
    if (!umDe(valor.giro, ['h', 'v', ...SENTIDOS])) return null;
    ordem.giro = valor.giro;
  }
  if (valor.fragata !== undefined) {
    const fragata = lerPeca(valor.fragata);
    if (!fragata) return null;
    ordem.fragata = fragata;
  }
  if (valor.lacre !== undefined) {
    if (!ehHash(valor.lacre)) return null;
    ordem.lacre = valor.lacre;
  }
  return ordemBemFormada(ordem) ? ordem : null;
}

function lerAtingida(item: unknown): CasaAtingida | null {
  const casa = lerCasa(item);
  if (!casa || !ehObjeto(item)) return null;
  if (item.estado === 'acerto') {
    return typeof item.primeiro === 'boolean' ? { ...casa, estado: 'acerto', primeiro: item.primeiro } : null;
  }
  return umDe(item.estado, ['agua', 'escudo']) ? { ...casa, estado: item.estado } : null;
}

function lerEfeito(valor: unknown): Efeito | null {
  if (!ehObjeto(valor) || !umDe<NavioId>(valor.navio, NAVIOS)) return null;
  const casas = lista(valor.casas, TOTAL_CASAS, lerAtingida);
  const afundados = lista(valor.afundados, NAVIOS.length, lerPeca);
  if (!casas || !afundados) return null;
  const efeito: Efeito = { navio: valor.navio, casas, afundados };
  // A ordem dos campos importa: a conferência compara os textos.
  if (valor.escudoQuebrou !== undefined) {
    if (valor.escudoQuebrou !== true) return null;
    efeito.escudoQuebrou = true;
  }
  if (valor.detectadas !== undefined) {
    const detectadas = lista(valor.detectadas, TOTAL_CASAS, lerCasa);
    if (!detectadas) return null;
    efeito.detectadas = detectadas;
  }
  if (valor.revelados !== undefined) {
    const revelados = lista(valor.revelados, PECAS.length, lerPeca);
    if (!revelados) return null;
    efeito.revelados = revelados;
  }
  if (valor.parouEm !== undefined) {
    const parouEm = lerCasa(valor.parouEm);
    if (valor.parouEm !== null && !parouEm) return null;
    efeito.parouEm = parouEm;
  }
  return efeito;
}
