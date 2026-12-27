// Único arquivo que conhece o PeerJS. Ver docs/04-multiplayer.md, seções 2, 7 e 9.

import Peer, { type DataConnection, type PeerOptions } from 'peerjs';
import { escreverMensagem, lerMensagem, type Envelope, type Mensagem, type MotivoRecusa } from './protocolo';
import { guardarSala, type Sala } from './sala';

export type Estado =
  | 'registrando' // falando com o PeerJS
  | 'aguardando' // anfitrião pronto, esperando o convidado
  | 'conectando' // convidado chamando o anfitrião
  | 'conectado'
  | 'caiu' // estava conectado e perdeu o rival
  | 'anfitriao-ausente'
  | 'bloqueado' // a rede não permitiu a conexão direta
  | 'sem-encontro' // o PeerJS não responde
  | 'codigo-em-uso' // a mesma sala está aberta em outra aba
  | 'recusado'
  | 'incompativel';

export type Rota = 'local' | 'direta' | 'intermediada' | 'desconhecida';

export type Ouvintes = {
  aoMudar(estado: Estado, motivo?: MotivoRecusa): void;
  aoConhecerRival(nome: string, retrato: number): void;
  aoReceber(envelope: Envelope): void;
  aoMedir(latencia: number, rota: Rota): void;
  /** Uma vez por segundo, mesmo com a aba em segundo plano. */
  aoTique(): void;
};

const PREFIXO = 'batalha-naval-';
const INTERVALO_SINAL = 5_000;
const LIMITE_SEM_SINAL = 15_000;
const LIMITE_CONEXAO = 20_000;
const LIMITE_OLA = 10_000;
const ESPERAS = [1_000, 2_000, 4_000, 8_000];

function opcoes(): PeerOptions {
  const ambiente = import.meta.env;
  const servidor: PeerOptions = ambiente.VITE_PEER_HOST
    ? { host: ambiente.VITE_PEER_HOST, port: Number(ambiente.VITE_PEER_PORT), path: '/', secure: false }
    : {};
  return {
    ...servidor,
    debug: 0,
    // Substitui o padrão do PeerJS, que ainda lista um TURN desativado e só atrasaria a conexão.
    config: { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] },
  };
}

export class Conexao {
  private peer?: Peer;
  private canal?: DataConnection;
  private tique?: Worker;
  private nova?: ReturnType<typeof setTimeout>;
  private tentativas = 0;
  private codigoOcupado = 0;
  private ultimoRecebido = 0;
  private ultimoSinal = 0;
  private jaConectou = false;
  /** O rival já se identificou neste canal. */
  private apresentado = false;
  private encerrada = false;

  constructor(
    private readonly sala: Sala,
    private readonly ouvintes: Ouvintes,
  ) {}

  iniciar(): void {
    this.tique = new Worker(new URL('./tique.worker.ts', import.meta.url), { type: 'module' });
    this.tique.onmessage = () => {
      this.conferirSinal();
      if (!this.encerrada) this.ouvintes.aoTique();
    };
    this.abrirPeer();
  }

  /** Falso quando não há rival conectado: quem chama decide o que fazer. */
  enviar(mensagem: Mensagem, seq: number): boolean {
    if (!this.canal?.open || !this.apresentado) return false;
    this.escrever(this.canal, mensagem, seq);
    return true;
  }

  tentarAgora(): void {
    this.tentativas = 0;
    this.codigoOcupado = 0;
    this.religar();
  }

  encerrar(): void {
    this.encerrada = true;
    clearTimeout(this.nova);
    this.tique?.terminate();
    this.peer?.destroy();
  }

  private get anfitriao(): boolean {
    return this.sala.papel === 'anfitriao';
  }

  private mudar(estado: Estado, motivo?: MotivoRecusa): void {
    if (!this.encerrada) this.ouvintes.aoMudar(estado, motivo);
  }

  private abrirPeer(): void {
    this.peer?.destroy();
    this.mudar(this.jaConectou ? 'caiu' : 'registrando');

    const peer = this.anfitriao ? new Peer(PREFIXO + this.sala.codigo, opcoes()) : new Peer(opcoes());
    this.peer = peer;
    const atual = (acao: () => void) => () => {
      if (!this.encerrada && this.peer === peer) acao();
    };

    peer.on('open', atual(() => {
      this.codigoOcupado = 0;
      if (this.canal?.open) return;
      if (!this.anfitriao) return this.chamar();
      this.tentativas = 0;
      this.mudar(this.jaConectou ? 'caiu' : 'aguardando');
    }));
    peer.on('connection', (canal) => {
      if (this.anfitriao) this.receberVisita(canal);
      else canal.close();
    });
    // Perder o PeerJS não derruba o canal direto; só impede religar depois.
    peer.on('disconnected', atual(() => this.agendar()));
    peer.on('error', (erro) => atual(() => this.tratarErro(erro.type))());
  }

  private tratarErro(tipo: string): void {
    switch (tipo) {
      case 'browser-incompatible':
        this.mudar('incompativel');
        return;
      case 'unavailable-id':
        // Logo após recarregar, o PeerJS pode ainda guardar o registro anterior.
        this.codigoOcupado += 1;
        if (this.codigoOcupado >= 4) this.mudar('codigo-em-uso');
        break;
      case 'peer-unavailable':
        this.mudar(this.jaConectou ? 'caiu' : 'anfitriao-ausente');
        break;
      case 'webrtc':
        break;
      default:
        if (!this.canal?.open) this.mudar('sem-encontro');
    }
    this.agendar();
  }

  private agendar(): void {
    clearTimeout(this.nova);
    const espera = ESPERAS[Math.min(this.tentativas, ESPERAS.length - 1)];
    this.tentativas += 1;
    this.nova = setTimeout(() => this.religar(), espera);
  }

  private religar(): void {
    if (this.encerrada) return;
    clearTimeout(this.nova);
    if (!this.peer || this.peer.destroyed) {
      // Recriar o Peer fecharia o canal direto, então só acontece sem rival conectado.
      if (!this.canal?.open) this.abrirPeer();
    } else if (this.peer.disconnected) {
      this.peer.reconnect();
    } else if (!this.anfitriao && !this.canal?.open) {
      this.chamar();
    }
  }

  /** Convidado: chama o anfitrião. */
  private chamar(): void {
    if (!this.peer) return;
    this.mudar(this.jaConectou ? 'caiu' : 'conectando');
    const anterior = this.canal;
    const canal = this.peer.connect(PREFIXO + this.sala.codigo, { reliable: true, serialization: 'raw' });
    this.canal = canal;
    anterior?.close();

    const limite = setTimeout(() => {
      if (this.canal !== canal || canal.open) return;
      this.canal = undefined;
      canal.close();
      if (!this.jaConectou) this.mudar('bloqueado');
      this.agendar();
    }, LIMITE_CONEXAO);

    canal.on('open', () => {
      clearTimeout(limite);
      this.apresentar(canal);
    });
    canal.on('data', (bruto) => {
      if (this.canal === canal) this.receber(canal, bruto);
    });
    canal.on('close', () => {
      clearTimeout(limite);
      this.cair(canal);
    });
  }

  /** Anfitrião: só aceita o canal depois de um `ola` válido do jogador certo. */
  private receberVisita(canal: DataConnection): void {
    const limite = setTimeout(() => canal.close(), LIMITE_CONEXAO + LIMITE_OLA);

    canal.on('data', (bruto) => {
      if (this.canal === canal) return this.receber(canal, bruto);
      const leitura = lerMensagem(bruto);
      if (!leitura.ok) {
        if (leitura.motivo === 'versao') this.recusar(canal, 'versao');
        return;
      }
      if (leitura.envelope.tipo !== 'ola') return;
      clearTimeout(limite);

      const { idJogador } = leitura.envelope.dados;
      if (this.sala.idRival && this.sala.idRival !== idJogador) return this.recusar(canal, 'sala-cheia');
      this.sala.idRival = idJogador;
      guardarSala(this.sala);

      const anterior = this.canal;
      this.canal = canal;
      anterior?.close();
      this.apresentar(canal);
      this.receber(canal, bruto);
    });
    canal.on('close', () => {
      clearTimeout(limite);
      this.cair(canal);
    });
  }

  private recusar(canal: DataConnection, motivo: MotivoRecusa): void {
    this.escrever(canal, { tipo: 'recusa', dados: { motivo } });
    setTimeout(() => canal.close(), 1_000); // tempo para a recusa chegar
  }

  private apresentar(canal: DataConnection): void {
    const { nome, idJogador, retrato } = this.sala;
    this.apresentado = false;
    this.ultimoRecebido = Date.now();
    this.ultimoSinal = 0;
    this.escrever(canal, { tipo: 'ola', dados: { nome, idJogador, ...(retrato === undefined ? {} : { retrato }) } });
  }

  private receber(canal: DataConnection, bruto: unknown): void {
    const leitura = lerMensagem(bruto);
    if (!leitura.ok) {
      if (leitura.motivo === 'versao') this.desistirDaSala('versao');
      return;
    }
    const { envelope } = leitura;
    this.ultimoRecebido = Date.now();

    switch (envelope.tipo) {
      case 'ola':
        this.jaConectou = true;
        this.tentativas = 0;
        this.apresentado = true;
        clearTimeout(this.nova);
        this.ouvintes.aoConhecerRival(envelope.dados.nome, envelope.dados.retrato ?? 0);
        this.mudar('conectado');
        return;
      case 'recusa':
        this.desistirDaSala(envelope.dados.motivo);
        return;
      case 'sinal':
        if (envelope.dados.resposta) void this.medir(canal, Date.now() - envelope.dados.hora);
        else this.sinalizar(canal, envelope.dados.hora, true);
        return;
      default:
        if (this.apresentado) this.ouvintes.aoReceber(envelope);
    }
  }

  private desistirDaSala(motivo: MotivoRecusa): void {
    this.mudar('recusado', motivo);
    this.encerrar();
  }

  private cair(canal: DataConnection): void {
    if (this.canal !== canal || this.encerrada) return;
    this.canal = undefined;
    if (this.jaConectou) this.mudar('caiu');
    if (!this.anfitriao) this.agendar();
    else if (!this.peer || this.peer.destroyed || this.peer.disconnected) this.agendar();
  }

  private conferirSinal(): void {
    const canal = this.canal;
    if (!canal?.open || !this.jaConectou) return;
    const agora = Date.now();
    if (agora - this.ultimoRecebido > LIMITE_SEM_SINAL) {
      this.cair(canal);
      canal.close();
    } else if (agora - this.ultimoSinal >= INTERVALO_SINAL) {
      this.ultimoSinal = agora;
      this.sinalizar(canal, agora, false);
    }
  }

  private sinalizar(canal: DataConnection, hora: number, resposta: boolean): void {
    this.escrever(canal, { tipo: 'sinal', dados: { hora, resposta } });
  }

  private escrever(canal: DataConnection, mensagem: Mensagem, seq = 0): void {
    if (!canal.open) return;
    void canal.send(escreverMensagem(mensagem, seq));
  }

  private async medir(canal: DataConnection, latencia: number): Promise<void> {
    const rota = await descobrirRota(canal.peerConnection);
    if (this.canal === canal && !this.encerrada) this.ouvintes.aoMedir(Math.max(0, latencia), rota);
  }
}

async function descobrirRota(conexao: RTCPeerConnection | undefined): Promise<Rota> {
  if (!conexao) return 'desconhecida';
  try {
    const dados = new Map<string, Record<string, unknown>>();
    (await conexao.getStats()).forEach((item) => dados.set(item.id, item));
    for (const par of dados.values()) {
      if (par.type !== 'candidate-pair' || par.state !== 'succeeded' || !par.nominated) continue;
      const tipos = [par.localCandidateId, par.remoteCandidateId].map(
        (id) => dados.get(String(id))?.candidateType,
      );
      if (tipos.includes('relay')) return 'intermediada';
      return tipos.every((tipo) => tipo === 'host') ? 'local' : 'direta';
    }
  } catch {
    // Só um diagnóstico: sem ele, a partida segue.
  }
  return 'desconhecida';
}
