// O estado da partida é sempre o resultado de aplicar, em ordem, as mensagens trocadas.
// Por isso, salvar e retomar é só guardar e reaplicar a lista.

import { lacrarFrota, sha256 } from '../rede/lacre';
import type { MensagemJogo, MotivoDesistencia } from '../rede/protocolo';
import { divergencias, type Lance } from '../regras/auditoria';
import { NAVIOS, TOTAL_CASAS } from '../regras/constantes';
import type { Peca } from '../regras/pecas';
import {
  naviosVivos,
  ordensValidas,
  registrar,
  resolver,
  type Defesa,
  type Ordem,
  type Visao,
} from '../regras/salva';

export type Autor = 'eu' | 'rival';
export type Fase = 'posicionando' | 'sorteando' | 'batalha' | 'fim';
export type Segredos = { frota: Peca[]; sal: string; numero: string };
export type LanceDe = Lance & { autor: Autor; porTempo: boolean };
export type MotivoFim = 'frota' | 'invalida' | MotivoDesistencia;

export type Estado = {
  numero: number;
  fase: Fase;
  segredos: Segredos | null;
  lacres: Partial<Record<Autor, { frota: string; sorteio: string }>>;
  sorteios: Partial<Record<Autor, string>>;
  primeiro: Autor | null;
  turno: number;
  vez: Autor | null;
  pendente: { autor: Autor; ordens: Ordem[]; porTempo: boolean } | null;
  defesa: Defesa;
  visao: Visao;
  vazios: Record<Autor, number>;
  lances: LanceDe[];
  fim: { vencedor: Autor | null; motivo: MotivoFim } | null;
  frotaRival: Peca[] | null;
  revelei: boolean;
  /** null: ainda não dá para conferir. Lista vazia: tudo certo. */
  conferencia: number[] | null;
  revanche: Record<Autor, boolean>;
};

export const outro = (autor: Autor): Autor => (autor === 'eu' ? 'rival' : 'eu');

export function novaPartida(numero = 1, primeiro: Autor | null = null): Estado {
  return {
    numero,
    fase: 'posicionando',
    segredos: null,
    lacres: {},
    sorteios: {},
    primeiro,
    turno: 0,
    vez: null,
    pendente: null,
    defesa: { frota: [], atingidas: new Set() },
    visao: { marcas: Array(TOTAL_CASAS).fill(null), afundados: [], boias: [] },
    vazios: { eu: 0, rival: 0 },
    lances: [],
    fim: null,
    frotaRival: null,
    revelei: false,
    conferencia: null,
    revanche: { eu: false, rival: false },
  };
}

function terminar(e: Estado, vencedor: Autor | null, motivo: MotivoFim): void {
  e.fase = 'fim';
  e.vez = null;
  e.pendente = null;
  e.fim = { vencedor, motivo };
}

function passarVez(e: Estado): void {
  e.pendente = null;
  e.vez = outro(e.vez!);
  e.turno += 1;
}

/** Navios que o autor ainda tem, segundo o que este lado sabe. */
export function vivosDe(e: Estado, autor: Autor) {
  if (autor === 'eu') return naviosVivos(e.defesa);
  return NAVIOS.filter((id) => !e.visao.afundados.some((p) => p.id === id));
}

const jaAtingida = (e: Estado, alvoDe: Autor) => (i: number) =>
  alvoDe === 'eu' ? e.defesa.atingidas.has(i) : e.visao.marcas[i] !== null;

export function ordensPermitidas(e: Estado, autor: Autor, ordens: readonly Ordem[]): boolean {
  return ordensValidas(ordens, e.turno, vivosDe(e, autor), jaAtingida(e, outro(autor)));
}

/**
 * Aplica uma mensagem e devolve o estado seguinte (o mesmo objeto, salvo na revanche).
 * Mensagem fora de hora interrompe a partida: é erro de programa ou trapaça.
 */
export function aplicar(
  e: Estado,
  autor: Autor,
  mensagem: MensagemJogo,
  anfitriao: boolean,
  segredos: Segredos | undefined,
): Estado {
  const invalida = () => (terminar(e, null, 'invalida'), e);

  if (mensagem.tipo === 'desistir') return desistir(e, autor, mensagem.dados.motivo);
  if (mensagem.tipo === 'revelar') return revelar(e, autor, mensagem.dados.frota, mensagem.dados.sal);
  if (mensagem.tipo === 'revanche') {
    if (e.fase !== 'fim') return invalida();
    e.revanche[autor] = true;
    // R-07: na revanche, começa quem não começou.
    return e.revanche.eu && e.revanche.rival ? novaPartida(e.numero + 1, e.primeiro && outro(e.primeiro)) : e;
  }
  if (e.fase === 'fim') return e; // cruzou com o fim no caminho

  switch (mensagem.tipo) {
    case 'lacre': {
      if (e.fase !== 'posicionando' || e.lacres[autor]) return invalida();
      e.lacres[autor] = mensagem.dados;
      if (autor === 'eu') {
        if (!segredos) return invalida();
        e.segredos = segredos;
        e.defesa.frota = segredos.frota;
      }
      if (e.lacres.eu && e.lacres.rival) e.fase = 'sorteando';
      return e;
    }
    case 'sorteio': {
      const lacre = e.lacres[autor];
      if (e.fase !== 'sorteando' || !lacre || e.sorteios[autor] || sha256(mensagem.dados.numero) !== lacre.sorteio) return invalida();
      e.sorteios[autor] = mensagem.dados.numero;
      const { eu, rival } = e.sorteios;
      if (!eu || !rival) return e;
      const bit = Number.parseInt(sha256((anfitriao ? eu + rival : rival + eu) + 'inicio')[0]!, 16) >> 3;
      e.primeiro ??= (bit === 0) === anfitriao ? 'eu' : 'rival';
      e.fase = 'batalha';
      e.turno = 1;
      e.vez = e.primeiro;
      return e;
    }
    case 'ataque': {
      const { turno, ordens, porTempo } = mensagem.dados;
      if (e.fase !== 'batalha' || e.vez !== autor || e.pendente || turno !== e.turno) return invalida();
      if (!ordensPermitidas(e, autor, ordens)) return invalida();
      e.pendente = { autor, ordens, porTempo };
      return e;
    }
    case 'resultado': {
      const { turno, ...resultado } = mensagem.dados;
      const { pendente } = e;
      if (e.fase !== 'batalha' || !pendente || pendente.autor === autor || turno !== e.turno) return invalida();
      // O meu próprio resultado já foi aplicado à defesa ao ser calculado aqui, inclusive ao retomar.
      const certo =
        autor === 'eu'
          ? JSON.stringify(resolver(e.defesa, pendente.ordens)) === JSON.stringify(resultado)
          : registrar(e.visao, pendente.ordens, resultado);
      if (!certo) return invalida();
      e.lances.push({ turno, autor: pendente.autor, porTempo: pendente.porTempo, ordens: pendente.ordens, resultado });
      e.vazios[pendente.autor] = pendente.porTempo && !pendente.ordens.length ? e.vazios[pendente.autor] + 1 : 0;
      if (resultado.fim) terminar(e, pendente.autor, 'frota');
      else passarVez(e);
      return e;
    }
  }
}

function desistir(e: Estado, autor: Autor, motivo: MotivoDesistencia): Estado {
  if (e.fim) {
    // Os dois lados deram o outro por ausente: ninguém vence, seja qual for a ordem de chegada.
    if (motivo === 'queda' && e.fim.motivo === 'queda' && e.fim.vencedor === outro(autor)) e.fim.vencedor = null;
    return e;
  }
  terminar(e, motivo === 'desistencia' ? outro(autor) : autor, motivo);
  return e;
}

function revelar(e: Estado, autor: Autor, frota: Peca[], sal: string): Estado {
  if (e.fase !== 'fim') return terminar(e, null, 'invalida'), e;
  if (autor === 'eu') {
    e.revelei = true;
    return e;
  }
  e.frotaRival = frota;
  const lacreCerto = lacrarFrota(frota, sal) === e.lacres.rival?.frota;
  e.conferencia = lacreCerto ? divergencias(frota, e.lances.filter((x) => x.autor === 'eu')) : [0];
  return e;
}

/** A resposta automática que o estado pede, se houver. Recalcular sempre dá o mesmo resultado. */
export function reagir(e: Estado): MensagemJogo | null {
  if (e.fase === 'sorteando' && e.segredos && !e.sorteios.eu) {
    return { tipo: 'sorteio', dados: { numero: e.segredos.numero } };
  }
  if (e.pendente?.autor === 'rival') {
    const copia: Defesa = { frota: e.defesa.frota, atingidas: new Set(e.defesa.atingidas) };
    return { tipo: 'resultado', dados: { turno: e.turno, ...resolver(copia, e.pendente.ordens) } };
  }
  if (e.fase === 'fim' && e.segredos && !e.revelei) {
    return { tipo: 'revelar', dados: { frota: e.segredos.frota, sal: e.segredos.sal } };
  }
  return null;
}

export const casaLivre = (e: Estado, i: number): boolean => e.visao.marcas[i] === null;
