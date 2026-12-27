import { expect } from 'vitest';
import { Partida, type Salvo } from '../src/partida/partida';
import { escreverMensagem, lerMensagem, type Mensagem } from '../src/rede/protocolo';
import { SENTIDOS, type Giro } from '../src/regras/areas';
import { ESPECIAIS, especiaisDe, NAVIOS, TOTAL_CASAS } from '../src/regras/constantes';
import { casaDe } from '../src/regras/pecas';
import { sorteador } from './apoio';

/** Duas partidas ligadas por um canal falso, com relógio e memória controlados. */
export class Mesa {
  agora = 1_000_000;
  ligada = false;
  filas: string[][] = [[], []];
  memoria: string[] = [];
  enviado: string[][] = [[], []];
  lados: Partida[] = [];
  usados = new Set<string>();
  /** Permite adulterar o que sai de um lado. */
  adulterar: (lado: number, m: Mensagem) => Mensagem = (_l, m) => m;

  constructor(readonly acaso: () => number) {
    this.abrir(0);
    this.abrir(1);
    this.ligar();
  }

  abrir(lado: number): void {
    const salvo = this.memoria[lado] ? (JSON.parse(this.memoria[lado]!) as Salvo) : null;
    this.lados[lado] = new Partida(
      {
        anfitriao: lado === 0,
        agora: () => this.agora,
        salvar: (s) => (this.memoria[lado] = JSON.stringify(s)),
        enviar: (m, seq) => {
          if (!this.ligada) return false;
          const texto = escreverMensagem(this.adulterar(lado, m), seq);
          this.enviado[lado]!.push(texto);
          this.filas[1 - lado]!.push(texto);
          return true;
        },
        aoMudar: () => {},
        acaso: this.acaso,
      },
      salvo,
    );
  }

  ligar(): void {
    this.ligada = true;
    for (const p of this.lados) p.aoConectar();
  }

  cair(): void {
    this.ligada = false;
    this.filas = [[], []];
    for (const p of this.lados) p.aoCair();
  }

  entregarUma(): boolean {
    const cheias = [0, 1].filter((l) => this.filas[l]!.length);
    if (!cheias.length) return false;
    const lado = cheias[Math.floor(this.acaso() * cheias.length)]!;
    const leitura = lerMensagem(this.filas[lado]!.shift());
    if (!leitura.ok) throw new Error('mensagem inválida no canal');
    this.lados[lado]!.receber(leitura.envelope);
    return true;
  }

  entregar(): void {
    while (this.entregarUma());
  }

  comecar(): this {
    for (const p of this.lados) p.ficarPronto();
    this.entregar();
    return this;
  }

  get daVez(): number {
    return this.lados[0]!.minhaVez ? 0 : 1;
  }

  mirarAoAcaso(lado: number): void {
    const p = this.lados[lado]!;
    for (const navio of NAVIOS) {
      const livres = p.estado.visao.marcas.flatMap((m, i) => (m ? [] : [i]));
      const pagaveis = especiaisDe(navio).filter((id) => p.energia[navio] >= ESPECIAIS[id].custo);
      const acao = pagaveis[Math.floor(this.acaso() * pagaveis.length * 2)] ?? 'padrao';
      if (acao === 'padrao') {
        p.mirar(navio, casaDe(livres[Math.floor(this.acaso() * livres.length)]!));
        continue;
      }
      this.usados.add(acao);
      const { mira } = ESPECIAIS[acao];
      const giros: Giro[] = mira === 'linha' ? [...SENTIDOS] : mira === 'faixa' ? ['h', 'v'] : [];
      p.mirar(navio, casaDe(Math.floor(this.acaso() * TOTAL_CASAS)), acao, giros[Math.floor(this.acaso() * giros.length)]);
    }
  }

  jogarAteOFim(aCadaPasso: () => void = () => {}): void {
    for (let n = 0; n < 5_000; n++) {
      const [a, b] = this.lados as [Partida, Partida];
      if (a.estado.fase === 'fim' && b.estado.fase === 'fim' && a.estado.conferencia && b.estado.conferencia) return;
      const p = this.lados[this.daVez]!;
      if (p.minhaVez) {
        this.mirarAoAcaso(this.daVez);
        p.atirar();
      }
      aCadaPasso();
      this.entregar();
    }
    throw new Error('a partida não terminou');
  }

  conferirIguais(): void {
    const [a, b] = this.lados.map((p) => p.estado) as [Partida['estado'], Partida['estado']];
    expect(a.fim!.motivo).toBe(b.fim!.motivo);
    expect(a.fim!.vencedor).toBe(b.fim!.vencedor && (b.fim!.vencedor === 'eu' ? 'rival' : 'eu'));
    expect(a.turno).toBe(b.turno);
    const visto = (e: typeof a) => e.visao.marcas.flatMap((m, i) => (m ? [i] : []));
    expect(visto(a)).toEqual([...b.defesa.atingidas].sort((x, y) => x - y));
    expect(visto(b)).toEqual([...a.defesa.atingidas].sort((x, y) => x - y));
  }
}

export const mesa = (semente = 7) => new Mesa(sorteador(semente));

/** T-40 e T-41: partidas inteiras, com mensagens repetidas de vez em quando. */
export function simularRepeticoes(de: number, ate: number): void {
  const usados = new Set<string>();
  for (let s = de; s < ate; s++) {
    const m = mesa(s).comecar();
    m.jogarAteOFim(() => {
      const fila = m.filas[Math.floor(m.acaso() * 2)]!;
      if (fila.length && m.acaso() < 0.3) fila.push(fila[0]!);
    });
    m.conferirIguais();
    expect(m.lados.map((p) => p.estado.conferencia)).toEqual([[], []]);
    for (const id of m.usados) usados.add(id);
  }
  expect(usados.size).toBe(12); // todos os especiais apareceram
}

/** T-42: quedas e páginas recarregadas em pontos aleatórios, inclusive entre ataque e resultado. */
export function simularQuedas(de: number, ate: number): void {
  for (let s = de; s < ate; s++) {
    const m = mesa(s);
    m.jogarAteOFim(() => {
      for (const p of m.lados) p.ficarPronto();
      const entregues = Math.floor(m.acaso() * 3);
      for (let i = 0; i < entregues; i++) m.entregarUma();
      if (m.acaso() < 0.4) {
        m.cair();
        for (const lado of [0, 1]) if (m.acaso() < 0.5) m.abrir(lado);
        m.agora += 1_000;
        m.ligar();
      }
    });
    m.conferirIguais();
    expect(m.lados.map((p) => p.estado.conferencia)).toEqual([[], []]);
  }
}
