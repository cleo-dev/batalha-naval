// Cada som vem de um arquivo de src/sons (ver LEIA-ME.md de lá) ou, sem arquivo, é sintetizado na hora.
// Nada toca antes do primeiro gesto do jogador.

import { el } from './dom';

export type NomeDoSom = 'disparo' | 'agua' | 'impacto' | 'naufragio' | 'radar' | 'torpedo' | 'pulso' | 'escudo' | 'vez' | 'alerta' | 'vitoria' | 'derrota';

const CHAVE = 'batalha-naval:som';
type Ajuste = { volume: number; mudo: boolean };

function lerAjuste(): Ajuste {
  try {
    const lido = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as Partial<Ajuste> | null;
    const volume = Number(lido?.volume);
    if (lido && volume >= 0 && volume <= 1) return { volume, mudo: lido.mudo === true };
  } catch {
    // Vale o padrão.
  }
  return { volume: 0.6, mudo: false };
}

const ruidos = new WeakMap<BaseAudioContext, AudioBuffer>();
function ruido(ctx: BaseAudioContext): AudioBuffer {
  let buffer = ruidos.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const dados = buffer.getChannelData(0);
    for (let i = 0; i < dados.length; i++) dados[i] = Math.random() * 2 - 1;
    ruidos.set(ctx, buffer);
  }
  return buffer;
}

/** Sobe rápido até `pico` e some em `dura` segundos. */
function envelope(ctx: BaseAudioContext, saida: AudioNode, t: number, pico: number, dura: number, ataque = 0.006): GainNode {
  const ganho = ctx.createGain();
  ganho.gain.setValueAtTime(0.0001, t);
  ganho.gain.exponentialRampToValueAtTime(pico, t + ataque);
  ganho.gain.exponentialRampToValueAtTime(0.0001, t + dura);
  ganho.connect(saida);
  return ganho;
}

type Chiado = { tipo: BiquadFilterType; de: number; ate: number; q?: number; pico: number; dura: number; ataque?: number };
function chiado(ctx: BaseAudioContext, saida: AudioNode, t: number, { tipo, de, ate, q = 0.7, pico, dura, ataque }: Chiado): void {
  const fonte = ctx.createBufferSource();
  fonte.buffer = ruido(ctx);
  const filtro = ctx.createBiquadFilter();
  filtro.type = tipo;
  filtro.Q.value = q;
  filtro.frequency.setValueAtTime(de, t);
  filtro.frequency.exponentialRampToValueAtTime(ate, t + dura);
  fonte.connect(filtro).connect(envelope(ctx, saida, t, pico, dura, ataque));
  fonte.start(t, Math.random() * 1.5);
  fonte.stop(t + dura);
}

type Tom = { onda?: OscillatorType; de: number; ate?: number; pico: number; dura: number; ataque?: number };
function tom(ctx: BaseAudioContext, saida: AudioNode, t: number, { onda = 'sine', de, ate = de, pico, dura, ataque }: Tom): void {
  const fonte = ctx.createOscillator();
  fonte.type = onda;
  fonte.frequency.setValueAtTime(de, t);
  fonte.frequency.exponentialRampToValueAtTime(ate, t + dura);
  fonte.connect(envelope(ctx, saida, t, pico, dura, ataque));
  fonte.start(t);
  fonte.stop(t + dura);
}

export const SONS: Record<NomeDoSom, (ctx: BaseAudioContext, saida: AudioNode, t: number) => void> = {
  disparo(ctx, saida, t) {
    tom(ctx, saida, t, { de: 150, ate: 38, pico: 0.6, dura: 0.4 });
    chiado(ctx, saida, t, { tipo: 'lowpass', de: 2600, ate: 160, pico: 0.4, dura: 0.35 });
  },
  agua(ctx, saida, t) {
    chiado(ctx, saida, t, { tipo: 'bandpass', de: 500, ate: 1900, q: 0.8, pico: 0.22, dura: 0.5, ataque: 0.05 });
    chiado(ctx, saida, t + 0.16, { tipo: 'highpass', de: 2400, ate: 4200, pico: 0.09, dura: 0.55, ataque: 0.08 });
  },
  impacto(ctx, saida, t) {
    tom(ctx, saida, t, { de: 95, ate: 28, pico: 0.75, dura: 0.7 });
    chiado(ctx, saida, t, { tipo: 'lowpass', de: 4200, ate: 120, pico: 0.65, dura: 0.7 });
    // Chapa que ressoa: parciais que não formam acorde.
    for (const [de, pico] of [[311, 0.06], [487, 0.045], [823, 0.03]] as const) tom(ctx, saida, t + 0.01, { onda: 'triangle', de, ate: de * 0.97, pico, dura: 0.55 });
  },
  naufragio(ctx, saida, t) {
    tom(ctx, saida, t, { de: 70, ate: 24, pico: 0.8, dura: 1.3 });
    tom(ctx, saida, t + 0.15, { onda: 'sawtooth', de: 128, ate: 52, pico: 0.09, dura: 1.6, ataque: 0.3 });
    tom(ctx, saida, t + 0.35, { onda: 'sawtooth', de: 173, ate: 61, pico: 0.06, dura: 1.5, ataque: 0.35 });
    chiado(ctx, saida, t, { tipo: 'lowpass', de: 1800, ate: 90, pico: 0.55, dura: 1.8, ataque: 0.03 });
    for (let n = 0; n < 7; n++) tom(ctx, saida, t + 0.8 + n * 0.13, { de: 190 + n * 34, ate: 420 + n * 40, pico: 0.05, dura: 0.12 });
  },
  radar(ctx, saida, t) {
    for (const [n, pico] of [[0, 0.3], [0.34, 0.13], [0.68, 0.055]] as const) tom(ctx, saida, t + n, { de: 1040, ate: 990, pico, dura: 0.6 });
  },
  torpedo(ctx, saida, t) {
    chiado(ctx, saida, t, { tipo: 'bandpass', de: 260, ate: 820, q: 2.2, pico: 0.55, dura: 0.85, ataque: 0.2 });
    tom(ctx, saida, t, { onda: 'triangle', de: 78, ate: 118, pico: 0.14, dura: 0.85, ataque: 0.15 });
  },
  pulso(ctx, saida, t) {
    tom(ctx, saida, t, { onda: 'sawtooth', de: 60, ate: 1400, pico: 0.13, dura: 0.5, ataque: 0.3 });
    tom(ctx, saida, t + 0.5, { onda: 'square', de: 210, ate: 30, pico: 0.12, dura: 0.7 });
    chiado(ctx, saida, t + 0.48, { tipo: 'bandpass', de: 5200, ate: 300, q: 1.4, pico: 0.4, dura: 0.7 });
  },
  escudo(ctx, saida, t) {
    for (const [de, pico] of [[392, 0.16], [588, 0.1], [881, 0.06]] as const) tom(ctx, saida, t, { onda: 'triangle', de, ate: de * 0.94, pico, dura: 0.6 });
  },
  vez(ctx, saida, t) {
    // Sino de bordo, duas batidas.
    for (const n of [0, 0.24]) for (const [de, pico] of [[659, 0.2], [1322, 0.09], [1986, 0.045], [2790, 0.02]] as const) tom(ctx, saida, t + n, { de, pico, dura: 1.1 });
  },
  alerta(ctx, saida, t) {
    tom(ctx, saida, t, { onda: 'triangle', de: 740, pico: 0.3, dura: 0.12 });
  },
  vitoria(ctx, saida, t) {
    for (const [n, de] of [[0, 196], [0.2, 247], [0.4, 294], [0.62, 392]] as const) {
      tom(ctx, saida, t + n, { onda: 'triangle', de, pico: 0.2, dura: n > 0.6 ? 1.6 : 0.5, ataque: 0.03 });
      tom(ctx, saida, t + n, { onda: 'sawtooth', de: de * 1.003, pico: 0.035, dura: n > 0.6 ? 1.4 : 0.45, ataque: 0.05 });
    }
  },
  derrota(ctx, saida, t) {
    for (const [n, de] of [[0, 147], [0.5, 131], [1, 98]] as const) {
      tom(ctx, saida, t + n, { onda: 'triangle', de, ate: de * 0.97, pico: 0.24, dura: n === 1 ? 2 : 0.8, ataque: 0.06 });
      tom(ctx, saida, t + n, { onda: 'sawtooth', de: de * 0.996, pico: 0.035, dura: n === 1 ? 1.7 : 0.7, ataque: 0.1 });
    }
  },
};

const ARQUIVOS = import.meta.glob<string>('../sons/*.{mp3,ogg,wav,m4a}', { eager: true, query: '?url', import: 'default' });
/** Gravações já prontas para tocar. `disparo-2.mp3` é uma variação de `disparo.mp3`. */
const gravados = new Map<string, AudioBuffer[]>();

async function carregarGravados(c: AudioContext): Promise<void> {
  await Promise.all(
    Object.entries(ARQUIVOS).map(async ([caminho, url]) => {
      const nome = /([a-z]+)(?:-\d+)?\.\w+$/.exec(caminho)?.[1];
      if (!nome) return;
      try {
        const buffer = await c.decodeAudioData(await (await fetch(url)).arrayBuffer());
        gravados.set(nome, [...(gravados.get(nome) ?? []), buffer]);
      } catch {
        // Arquivo que o navegador não lê: fica o som sintetizado.
      }
    }),
  );
}

function tocarGravado(c: AudioContext, saida: AudioNode, nome: string, t: number): number {
  const opcoes = gravados.get(nome);
  if (!opcoes) return 0;
  const fonte = c.createBufferSource();
  fonte.buffer = opcoes[Math.floor(Math.random() * opcoes.length)]!;
  fonte.playbackRate.value = 0.96 + Math.random() * 0.08; // repetido, não soa idêntico
  fonte.connect(saida);
  fonte.start(t);
  return (fonte.buffer.duration / 0.96) * 1000;
}

let ajuste = lerAjuste();
let ctx: AudioContext | undefined;
let geral: GainNode | undefined;
let mar: GainNode | undefined;
let querMar = false;

const nivel = () => (ajuste.mudo ? 0 : ajuste.volume ** 1.6);

/** Mar que vai e vem, com um fio de vento por cima. */
function ligarMar(c: AudioContext, saida: AudioNode): GainNode {
  const ganho = c.createGain();
  ganho.gain.value = 0;
  ganho.connect(saida);
  const gravado = gravados.get('mar')?.[0];
  if (gravado) {
    const fonte = c.createBufferSource();
    fonte.buffer = gravado;
    fonte.loop = true;
    fonte.connect(ganho);
    fonte.start();
    return ganho;
  }
  for (const [tipo, frequencia, q, nivelBase, onda, ciclo] of [['lowpass', 320, 0.5, 0.2, 0.1, 0.09], ['bandpass', 760, 3.5, 0.022, 0.018, 0.053]] as const) {
    const fonte = c.createBufferSource();
    fonte.buffer = ruido(c);
    fonte.loop = true;
    const filtro = c.createBiquadFilter();
    filtro.type = tipo;
    filtro.frequency.value = frequencia;
    filtro.Q.value = q;
    const base = c.createGain();
    base.gain.value = nivelBase;
    const vaivem = c.createOscillator();
    vaivem.frequency.value = ciclo;
    const forca = c.createGain();
    forca.gain.value = onda;
    vaivem.connect(forca).connect(base.gain);
    fonte.connect(filtro).connect(base).connect(ganho);
    fonte.start();
    vaivem.start();
  }
  return ganho;
}

function acordar(): void {
  if (!ctx) {
    if (typeof AudioContext === 'undefined') return;
    ctx = new AudioContext();
    const limite = ctx.createDynamicsCompressor(); // várias explosões juntas não estouram
    limite.connect(ctx.destination);
    geral = ctx.createGain();
    geral.gain.value = nivel();
    geral.connect(limite);
    const [c, g] = [ctx, geral];
    void carregarGravados(c).then(() => {
      mar = ligarMar(c, g);
      ambiente(querMar);
    });
  }
  if (ctx.state !== 'running') void ctx.resume().catch(() => {});
}
addEventListener('pointerdown', acordar, { capture: true });
addEventListener('keydown', acordar, { capture: true });

/** Liga ou desliga o mar de fundo, sem corte brusco. */
export function ambiente(ligado: boolean): void {
  querMar = ligado;
  if (ctx && mar) mar.gain.setTargetAtTime(ligado ? 1 : 0, ctx.currentTime, 1.2);
}

/** Agenda sons, com atraso em ms. Devolve como calar os que ainda não terminaram. */
export function tocar(...sons: (readonly [nome: NomeDoSom, atraso?: number, forca?: number])[]): () => void {
  if (!ctx || !geral || ctx.state !== 'running' || ajuste.mudo) return () => {};
  const c = ctx;
  const grupo = c.createGain();
  grupo.connect(geral);
  let fim = 0;
  for (const [nome, atraso = 0, forca = 1] of sons) {
    const saida = c.createGain();
    saida.gain.value = forca;
    saida.connect(grupo);
    const t = c.currentTime + 0.01 + atraso / 1000;
    const dura = tocarGravado(c, saida, nome, t);
    if (!dura) SONS[nome](c, saida, t);
    fim = Math.max(fim, atraso + Math.max(4_000, dura + 200));
  }
  setTimeout(() => grupo.disconnect(), fim);
  return () => grupo.gain.setTargetAtTime(0, c.currentTime, 0.04);
}

/** Botão de mudo e volume. */
export function controleDeSom(): HTMLElement {
  const botao = el('button', { type: 'button', click: () => mudar({ mudo: !ajuste.mudo }) });
  const volume = el('input', { type: 'range', min: '0', max: '100', step: '5', 'aria-label': 'Volume', input: () => mudar({ volume: Number(volume.value) / 100, mudo: volume.value === '0' }) });
  const mostrar = () => {
    botao.textContent = ajuste.mudo ? 'Som desligado' : 'Som ligado';
    volume.value = String(ajuste.mudo ? 0 : ajuste.volume * 100);
  };
  const mudar = (novo: Partial<Ajuste>) => {
    ajuste = { ...ajuste, ...novo };
    if (!ajuste.mudo && !ajuste.volume) ajuste.volume = 0.6;
    if (ctx && geral) geral.gain.setTargetAtTime(nivel(), ctx.currentTime, 0.03);
    try {
      localStorage.setItem(CHAVE, JSON.stringify(ajuste));
    } catch {
      // A escolha só não será lembrada.
    }
    mostrar();
  };
  mostrar();
  return el('div', { class: 'som' }, botao, volume);
}
