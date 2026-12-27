// O estado da partida é sempre o resultado de aplicar, em ordem, as mensagens trocadas.
// Por isso, salvar e retomar é só guardar e reaplicar a lista.

import { acasoDe, lacrarEscudo, lacrarFrota, numeroDoTurno, sha256 } from '../rede/lacre';
import type { EscudoRevelado, MensagemJogo, MotivoDesistencia } from '../rede/protocolo';
import { divergencias, type Lance } from '../regras/auditoria';
import { NAVIOS, TIROS_DO_ESCUDO } from '../regras/constantes';
import { aposAtacar, aposDefender, semEnergia, type Energia } from '../regras/energia';
import type { Peca } from '../regras/pecas';
import {
  casasDoEscudo,
  erguerEscudo,
  naviosVivos,
  novaDefesa,
  novaVisao,
  ordensValidas,
  registrar,
  resolver,
  verPeca,
  type Defesa,
  type Ordem,
  type Visao,
} from '../regras/salva';

export type Autor = 'eu' | 'rival';
export type Fase = 'posicionando' | 'sorteando' | 'batalha' | 'fim';
export type Segredos = { frota: Peca[]; sal: string; numero: string; escudos: EscudoRevelado[] };
/** `numeros`: o secreto de quem atacou e o de quem defendeu, que juntos fazem o sorteio dos Foguetes. */
export type LanceDe = Lance & { autor: Autor; porTempo: boolean; numeros: [ataque: string, defesa: string] };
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
  pendente: { autor: Autor; ordens: Ordem[]; porTempo: boolean; numero: string } | null;
  defesa: Defesa;
  visao: Visao;
  /** Só a minha: a do rival é secreta (R-25). */
  energia: Energia;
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
    defesa: novaDefesa(),
    visao: novaVisao(),
    energia: semEnergia(),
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

function passarVez(e: Estado, pulso: boolean): void {
  e.pendente = null;
  // R-31: o turno do rival é pulado e quem usou o Pulso joga de novo.
  if (!pulso) e.vez = outro(e.vez!);
  e.turno += pulso ? 2 : 1;
}

/** Navios que o autor ainda tem, segundo o que este lado sabe. */
export function vivosDe(e: Estado, autor: Autor) {
  if (autor === 'eu') return naviosVivos(e.defesa);
  return NAVIOS.filter((id) => !e.visao.afundados.some((p) => p.id === id));
}

const jaAtingida = (e: Estado, alvoDe: Autor) => (i: number) =>
  alvoDe === 'eu' ? e.defesa.atingidas.has(i) : e.visao.marcas[i] !== null;

export function ordensPermitidas(e: Estado, autor: Autor, ordens: readonly Ordem[]): boolean {
  return ordensValidas(ordens, e.turno, vivosDe(e, autor), jaAtingida(e, outro(autor)), autor === 'eu' ? e.energia : null);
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
  if (mensagem.tipo === 'revelar') return revelar(e, autor, mensagem.dados);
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
      const { turno, ordens, porTempo, numero } = mensagem.dados;
      if (e.fase !== 'batalha' || e.vez !== autor || e.pendente || turno !== e.turno) return invalida();
      if (!ordensPermitidas(e, autor, ordens)) return invalida();
      e.pendente = { autor, ordens, porTempo, numero };
      for (const { acao, fragata } of ordens) {
        if (acao === 'escudo' && autor === 'rival') e.visao.escudo = TIROS_DO_ESCUDO;
        if (acao === 'escudo' && autor === 'eu') {
          const posicao = e.segredos?.escudos.find((x) => x.turno === turno);
          const casas = posicao && casasDoEscudo(e.defesa.frota, posicao);
          if (!casas) return invalida();
          erguerEscudo(e.defesa, casas);
        }
        if (fragata && autor === 'rival') verPeca(e.visao, fragata);
      }
      return e;
    }
    case 'resultado': {
      const { turno, numero, ...resultado } = mensagem.dados;
      const { pendente } = e;
      if (e.fase !== 'batalha' || !pendente || pendente.autor === autor || turno !== e.turno) return invalida();
      // O meu próprio resultado já foi aplicado à defesa ao ser calculado aqui, inclusive ao retomar.
      const atingidasAntes = new Set(e.defesa.atingidas);
      const acaso = acasoDe(pendente.numero + numero);
      const certo =
        autor === 'eu'
          ? JSON.stringify(resolver(e.defesa, pendente.ordens, acaso)) === JSON.stringify(resultado)
          : registrar(e.visao, pendente.ordens, resultado, acaso);
      if (!certo) return invalida();
      const { ordens, porTempo } = pendente;
      e.lances.push({ turno, autor: pendente.autor, porTempo, ordens, resultado, numeros: [pendente.numero, numero] });
      if (autor === 'eu') aposDefender(e.energia, e.defesa.frota, atingidasAntes, resultado.efeitos);
      else aposAtacar(e.energia, turno, vivosDe(e, 'eu'), ordens, resultado.efeitos);
      e.vazios[pendente.autor] = pendente.porTempo && !pendente.ordens.length ? e.vazios[pendente.autor] + 1 : 0;
      if (resultado.fim) terminar(e, pendente.autor, 'frota');
      else passarVez(e, ordens.some((o) => o.acao === 'pulso'));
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

function revelar(
  e: Estado,
  autor: Autor,
  { frota, sal, escudos }: { frota: Peca[]; sal: string; escudos: EscudoRevelado[] },
): Estado {
  if (e.fase !== 'fim') return terminar(e, null, 'invalida'), e;
  if (autor === 'eu') {
    e.revelei = true;
    return e;
  }
  e.frotaRival = frota;
  if (lacrarFrota(frota, sal) !== e.lacres.rival?.frota) {
    e.conferencia = [0];
    return e;
  }
  const lances = e.lances.map((x) => ({ ...x, doRival: x.autor === 'rival', acaso: acasoDe(x.numeros.join('')) }));
  const turnos = divergencias(frota, new Map(escudos.map((x) => [x.turno, { l: x.l, c: x.c }])), lances);
  // O número de cada turno e a posição de cada escudo têm de sair do sal lacrado no começo.
  for (const { turno, autor: de, ordens, numeros } of e.lances) {
    const escudo = ordens.find((o) => o.acao === 'escudo');
    const posicao = escudos.find((x) => x.turno === turno);
    const falso =
      de === 'eu'
        ? numeros[1] !== numeroDoTurno(sal, turno)
        : !!escudo && (!posicao || lacrarEscudo(posicao, turno, sal) !== escudo.lacre);
    if (falso && !turnos.includes(turno)) turnos.push(turno);
  }
  e.conferencia = turnos.sort((a, b) => a - b);
  return e;
}

/** A resposta automática que o estado pede, se houver. Recalcular sempre dá o mesmo resultado. */
export function reagir(e: Estado): MensagemJogo | null {
  if (e.fase === 'sorteando' && e.segredos && !e.sorteios.eu) {
    return { tipo: 'sorteio', dados: { numero: e.segredos.numero } };
  }
  if (e.pendente?.autor === 'rival' && e.segredos) {
    const { frota, atingidas, escudo } = e.defesa;
    const copia: Defesa = { frota, atingidas: new Set(atingidas), escudo: escudo && { ...escudo } };
    const numero = numeroDoTurno(e.segredos.sal, e.turno);
    const resultado = resolver(copia, e.pendente.ordens, acasoDe(e.pendente.numero + numero));
    return { tipo: 'resultado', dados: { turno: e.turno, numero, ...resultado } };
  }
  if (e.fase === 'fim' && e.segredos && !e.revelei) {
    return { tipo: 'revelar', dados: { frota: e.segredos.frota, sal: e.segredos.sal, escudos: e.segredos.escudos } };
  }
  return null;
}

export const casaLivre = (e: Estado, i: number): boolean => e.visao.marcas[i] === null;
