// Conduz a partida deste lado: guarda antes de enviar, reenvia o que faltou, cuida das miras e dos prazos.

import { lacrarEscudo, lacrarFrota, segredoAleatorio, sha256 } from '../rede/lacre';
import type { Envelope, MensagemJogo, MotivoDesistencia } from '../rede/protocolo';
import {
  AUSENCIA_MAXIMA,
  custoDe,
  ESPECIAIS,
  LIMITE_TURNO_1,
  TEMPO_POSICIONAR,
  TEMPO_TURNO,
  VAZIOS_PARA_ENCERRAR,
  type Acao,
  type NavioId,
} from '../regras/constantes';
import { frotaValida, indice, podeFicar, sortearFrota, type Casa, type Peca } from '../regras/pecas';
import type { Giro } from '../regras/areas';
import type { Energia } from '../regras/energia';
import { casasDoEscudo, type Ordem } from '../regras/salva';
import { aplicar, casaLivre, novaPartida, ordensPermitidas, reagir, vivosDe, type Autor, type Estado, type Segredos } from './estado';

/** Tempo dado antes do relógio para ver o resultado do turno anterior. */
export const FOLGA = 5_000;

/** O que um navio vai fazer neste turno. `casa` é do próprio campo no Escudo e não tem uso no Pulso. */
export type Mira = { acao: Acao; casa: Casa; giro?: Giro };

export type Salvo = {
  v: 3;
  eventos: { de: Autor; m: MensagemJogo }[];
  segredos: Segredos[];
  rascunho: Peca[];
  miras: [NavioId, Mira][];
  prazo: { chave: string; fim: number } | null;
  ausencia: number;
};

export type Meio = {
  anfitriao: boolean;
  agora(): number;
  salvar(salvo: Salvo): void;
  /** Falso se não há conexão; a mensagem é reenviada ao religar. */
  enviar(mensagem: MensagemJogo | { tipo: 'retomar'; dados: { recebidas: number } }, seq: number): boolean;
  aoMudar(): void;
  acaso?: () => number;
};

export class Partida {
  estado: Estado = novaPartida();
  private salvo: Salvo;
  private enviadas: MensagemJogo[] = [];
  private recebidas = 0;
  private conectado = false;
  private ausenteDesde: number | null = null;
  private congeladoEm: number | null = null;
  private pedidoEm = -Infinity;

  constructor(
    private readonly meio: Meio,
    salvo?: Salvo | null,
  ) {
    this.salvo = salvo ?? {
      v: 3,
      eventos: [],
      segredos: [],
      rascunho: this.sortear(),
      miras: [],
      prazo: null,
      ausencia: 0,
    };
    for (const { de, m } of this.salvo.eventos) this.contabilizar(de, m);
    if (salvo) this.ausenteDesde = meio.agora();
    this.reagirTudo();
    this.guardar();
  }

  // --- leitura para a tela ---

  get frota(): readonly Peca[] {
    return this.estado.segredos?.frota ?? this.salvo.rascunho;
  }

  get energia(): Readonly<Energia> {
    return this.estado.energia;
  }

  get miras(): ReadonlyMap<NavioId, Mira> {
    return new Map(this.salvo.miras);
  }

  get pronto(): boolean {
    return !!this.estado.lacres.eu;
  }

  get minhaVez(): boolean {
    return this.estado.vez === 'eu' && !this.estado.pendente;
  }

  /** Milissegundos restantes, ou null quando não há prazo correndo. */
  get restante(): number | null {
    if (!this.salvo.prazo) return null;
    return Math.max(0, this.salvo.prazo.fim - (this.congeladoEm ?? this.meio.agora()));
  }

  get ausenciaDoRival(): number {
    return this.salvo.ausencia + (this.ausenteDesde === null ? 0 : this.meio.agora() - this.ausenteDesde);
  }

  /** R-44 e R-45: o que permite encerrar sem esperar mais, se algo permitir. */
  get podeEncerrar(): Extract<MotivoDesistencia, 'inatividade' | 'queda'> | null {
    if (this.estado.fase === 'fim' || !this.estado.lacres.rival) return null;
    if (!this.conectado && this.ausenciaDoRival >= AUSENCIA_MAXIMA) return 'queda';
    if (this.estado.vazios.rival >= VAZIOS_PARA_ENCERRAR) return 'inatividade';
    return null;
  }

  // --- ações do jogador ---

  mover(peca: Peca): boolean {
    if (this.pronto || !podeFicar(peca, this.salvo.rascunho)) return false;
    this.salvo.rascunho = this.salvo.rascunho.map((p) => (p.id === peca.id ? peca : p));
    this.concluir();
    return true;
  }

  embaralhar(): void {
    if (this.pronto) return;
    this.salvo.rascunho = this.sortear();
    this.concluir();
  }

  ficarPronto(): void {
    if (this.pronto || this.estado.fase !== 'posicionando' || !frotaValida(this.salvo.rascunho)) return;
    const segredos = { frota: this.salvo.rascunho, sal: segredoAleatorio(), numero: segredoAleatorio(), escudos: [] };
    this.salvo.segredos[this.estado.numero - 1] = segredos;
    this.falar({
      tipo: 'lacre',
      dados: { frota: lacrarFrota(segredos.frota, segredos.sal), sorteio: sha256(segredos.numero) },
    });
  }

  /** Devolve o motivo quando a mira não é aceita. */
  mirar(navio: NavioId, casa: Casa, acao: Acao = 'padrao', giro?: Giro): string | null {
    if (!this.minhaVez) return 'Espere a sua vez.';
    if (!vivosDe(this.estado, 'eu').includes(navio)) return 'Este navio afundou.';
    if (this.energia[navio] < custoDe(acao)) return 'Energia insuficiente.';
    if (acao === 'padrao' && !casaLivre(this.estado, indice(casa))) return 'Esta casa já foi atingida.';
    if (acao === 'escudo' && !casasDoEscudo(this.frota, casa)) return 'O escudo não pode cobrir a própria Corveta.';
    const outras = this.salvo.miras.filter(([id]) => id !== navio);
    if (acao === 'padrao' && outras.some(([, m]) => m.acao === 'padrao' && indice(m.casa) === indice(casa))) return 'Outro navio já mira esta casa.';
    if (this.estado.turno === 1 && outras.length >= LIMITE_TURNO_1) {
      return `No primeiro turno, só ${LIMITE_TURNO_1} navios atiram.`;
    }
    this.salvo.miras = [...outras, [navio, { acao, casa: { l: casa.l, c: casa.c }, ...(giro && { giro }) }]];
    this.concluir();
    return null;
  }

  desmirar(navio: NavioId): void {
    this.salvo.miras = this.salvo.miras.filter(([id]) => id !== navio);
    this.concluir();
  }

  atirar(porTempo = false): void {
    if (!this.minhaVez) return;
    const { turno, segredos } = this.estado;
    const escudo = this.salvo.miras.find(([, m]) => m.acao === 'escudo')?.[1].casa;
    const ordens = this.salvo.miras.map(([navio, mira]) => this.ordemDe(navio, mira));
    if (!segredos || !ordensPermitidas(this.estado, 'eu', ordens)) return;
    if (escudo) segredos.escudos.push({ turno, l: escudo.l, c: escudo.c });
    this.salvo.miras = [];
    this.falar({ tipo: 'ataque', dados: { turno, porTempo, numero: segredoAleatorio(), ordens } });
  }

  desistir(): void {
    // Com um tiro no ar, o resultado pode encerrar a partida ao mesmo tempo; espera a resposta.
    if (this.estado.fase === 'fim' || this.estado.pendente) return;
    this.falar({ tipo: 'desistir', dados: { motivo: 'desistencia' } });
  }

  encerrarPorAusencia(): void {
    const motivo = this.podeEncerrar;
    if (motivo) this.falar({ tipo: 'desistir', dados: { motivo } });
  }

  pedirRevanche(): void {
    if (this.estado.fase === 'fim' && !this.estado.revanche.eu) this.falar({ tipo: 'revanche', dados: {} });
  }

  // --- conexão ---

  aoConectar(): void {
    const agora = this.meio.agora();
    if (this.congeladoEm !== null && this.salvo.prazo) this.salvo.prazo.fim += agora - this.congeladoEm;
    if (this.ausenteDesde !== null) this.salvo.ausencia += agora - this.ausenteDesde;
    this.congeladoEm = null;
    this.ausenteDesde = null;
    this.conectado = true;
    this.pedirQueFalta();
    this.concluir();
  }

  aoCair(): void {
    if (!this.conectado) return;
    this.conectado = false;
    this.ausenteDesde = this.congeladoEm = this.meio.agora();
    this.meio.aoMudar();
  }

  receber(envelope: Envelope): void {
    switch (envelope.tipo) {
      case 'ola':
      case 'recusa':
      case 'sinal':
        return; // tratadas na conexão
      case 'retomar':
        for (let n = envelope.dados.recebidas; n < this.enviadas.length; n++) {
          this.meio.enviar(this.enviadas[n]!, n + 1);
        }
        return;
      default: {
        const { v: _v, seq, ...mensagem } = envelope;
        if (seq <= this.recebidas) return; // repetida
        if (seq > this.recebidas + 1) {
          // Com intervalo mínimo, para que uma mensagem ilegível não vire um pedido sem fim.
          if (this.meio.agora() - this.pedidoEm > 2_000) this.pedirQueFalta();
          return;
        }
        this.incluir('rival', mensagem as MensagemJogo);
      }
    }
  }

  /** Chamar várias vezes por segundo, também com a aba em segundo plano. */
  tique(): void {
    if (this.congeladoEm !== null || this.restante !== 0) return;
    if (this.estado.fase === 'posicionando' && !this.pronto) this.ficarPronto(); // R-05
    else if (this.minhaVez) this.atirar(true); // R-11
  }

  // --- interno ---

  private ordemDe(navio: NavioId, { acao, casa, giro }: Mira): Ordem {
    const semAlvo = acao !== 'padrao' && ['proprio', 'nenhum'].includes(ESPECIAIS[acao].mira);
    const ordem: Ordem = { navio, acao, casa: semAlvo ? null : casa };
    if (giro) ordem.giro = giro;
    if (acao === 'missil') ordem.fragata = this.frota.find((p) => p.id === 'fragata')!;
    if (acao === 'escudo') ordem.lacre = lacrarEscudo(casa, this.estado.turno, this.estado.segredos!.sal);
    return ordem;
  }

  private sortear(): Peca[] {
    return sortearFrota(this.meio.acaso ?? (() => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32));
  }

  private pedirQueFalta(): void {
    this.pedidoEm = this.meio.agora();
    this.meio.enviar({ tipo: 'retomar', dados: { recebidas: this.recebidas } }, 0);
  }

  private contabilizar(de: Autor, m: MensagemJogo): void {
    if (de === 'eu') this.enviadas.push(m);
    else this.recebidas += 1;
    const anterior = this.estado;
    this.estado = aplicar(anterior, de, m, this.meio.anfitriao, this.salvo.segredos[anterior.numero - 1]);
  }

  private falar(m: MensagemJogo): void {
    this.incluir('eu', m);
  }

  private incluir(de: Autor, m: MensagemJogo): void {
    const partida = this.estado.numero;
    const jaEnviadas = this.enviadas.length;
    this.salvo.eventos.push({ de, m });
    this.contabilizar(de, m);
    this.reagirTudo();
    if (this.estado.numero !== partida) {
      this.salvo.rascunho = this.sortear();
      this.salvo.ausencia = 0;
    }
    if (!this.minhaVez) this.salvo.miras = [];
    this.concluir(jaEnviadas);
  }

  private reagirTudo(): void {
    for (let m = reagir(this.estado); m; m = reagir(this.estado)) {
      this.salvo.eventos.push({ de: 'eu', m });
      this.contabilizar('eu', m);
    }
  }

  private concluir(jaEnviadas = this.enviadas.length): void {
    this.ajustarPrazo();
    this.guardar(); // sempre antes de enviar
    for (let n = jaEnviadas; n < this.enviadas.length; n++) this.meio.enviar(this.enviadas[n]!, n + 1);
    this.meio.aoMudar();
  }

  private guardar(): void {
    this.meio.salvar(this.salvo);
  }

  private ajustarPrazo(): void {
    const { fase, numero, turno } = this.estado;
    const chave = fase === 'posicionando' ? `${numero}` : fase === 'batalha' ? `${numero}.${turno}` : null;
    if (!chave) {
      this.salvo.prazo = null;
    } else if (this.salvo.prazo?.chave !== chave) {
      // O relógio do posicionamento só começa quando os dois estão na sala.
      if (fase === 'posicionando' && !this.conectado) return;
      const duracao = fase === 'posicionando' ? TEMPO_POSICIONAR : TEMPO_TURNO + FOLGA;
      this.salvo.prazo = { chave, fim: this.meio.agora() + duracao };
      if (this.congeladoEm !== null) this.congeladoEm = this.meio.agora();
    }
  }
}
