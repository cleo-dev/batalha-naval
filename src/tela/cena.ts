// A cena de combate: os navios que atacam entram grandes pela lateral, atiram, fumegam e saem.
// Tudo é desenhado em canvas a partir do tempo decorrido, sem guardar estado entre quadros.

import { indice } from '../regras/pecas';
import type { NavioId } from '../regras/constantes';
import { NAVIOS_DE_LADO, naImagem, PERFIL } from './perfil';
import type { Ponto } from './projecao';

const guardadas = new Map<string, HTMLImageElement>();
function imagem(nome: string): HTMLImageElement | null {
  let img = guardadas.get(nome);
  if (!img) {
    img = new Image();
    img.src = `${import.meta.env.BASE_URL}arte/cena-${nome}.webp`;
    guardadas.set(nome, img);
  }
  return img.complete && img.naturalWidth ? img : null;
}

/** Baixa as imagens antes do primeiro tiro. */
export function adiantarCena(): void {
  for (const nome of [...Object.keys(NAVIOS_DE_LADO), 'aviao', 'explosao', 'coluna', 'fumaca']) imagem(nome);
}

type Folha = { nome: string; colunas: number; linhas: number; quadros: number; /** Altura do chão no quadro, de 0 a 1. */ chao: number };
const EXPLOSAO: Folha = { nome: 'explosao', colunas: 5, linhas: 4, quadros: 20, chao: 0.78 };
const COLUNA: Folha = { nome: 'coluna', colunas: 4, linhas: 3, quadros: 12, chao: 0.84 };
const FUMACA: Folha = { nome: 'fumaca', colunas: 4, linhas: 2, quadros: 8, chao: 0.5 };

function desenharQuadro(c: CanvasRenderingContext2D, folha: Folha, n: number, p: Ponto, lado: number): void {
  const img = imagem(folha.nome);
  if (!img || n < 0 || n >= folha.quadros) return;
  const w = img.naturalWidth / folha.colunas;
  const h = img.naturalHeight / folha.linhas;
  c.drawImage(img, (n % folha.colunas) * w, Math.floor(n / folha.colunas) * h, w, h, p.x - lado / 2, p.y - lado * folha.chao, lado, lado);
}

/** Um número fixo entre 0 e 1 para cada semente. */
export const acaso = (n: number): number => {
  const v = Math.sin((n + 1) * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};

const tocarFolha = (folha: Folha) => (c: CanvasRenderingContext2D, p: Ponto, t: number, lado: number): void => {
  c.globalAlpha = 1;
  desenharQuadro(c, folha, Math.floor(t * folha.quadros), p, lado);
};
export const explodir = tocarFolha(EXPLOSAO);
export const espirrar = tocarFolha(COLUNA);

export function nuvem(c: CanvasRenderingContext2D, p: Ponto, lado: number, alfa: number, forma: number, clara: boolean): void {
  if (alfa <= 0.01) return;
  c.globalAlpha = Math.min(1, alfa);
  desenharQuadro(c, FUMACA, (clara ? 4 : 0) + (forma % 4), p, lado);
  c.globalAlpha = 1;
}

/** Coluna de fumaça que não para de subir. */
export function fumegar(c: CanvasRenderingContext2D, p: Ponto, lado: number, agora: number, semente: number, { nuvens = 7, dura = 3_400, alfa = 0.75, vento = 0.9, clara = false } = {}): void {
  for (let k = 0; k < nuvens; k++) {
    const volta = agora / dura + k / nuvens + acaso(semente);
    const t = volta % 1;
    const forma = Math.floor(volta) + k + semente;
    const x = p.x + lado * (vento * t ** 1.4 + (acaso(forma) - 0.5) * 0.5 * t + Math.sin(t * 5 + semente) * 0.08);
    nuvem(c, { x, y: p.y - lado * 2.3 * t }, lado * (0.45 + 1.15 * t), alfa * Math.min(1, t * 6) * (1 - t) ** 1.2, forma, clara);
  }
}

const suave = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

export const ENTRADA = 800;
const SAIDA = 450;

/** Os navios que atiram nesta salva, em formação na lateral de onde vem o ataque. */
export class Esquadra {
  constructor(
    private readonly navios: readonly { id: NavioId; /** Quando atira, em ms. */ atira: number }[],
    private readonly direita: boolean,
    /** Onde acaba o cabeçalho. */
    private readonly teto: () => number,
    private readonly fim: number,
  ) {}

  private lugar(n: number, t: number) {
    const { id, atira } = this.navios[n]!;
    const total = this.navios.length;
    const { comprimento } = NAVIOS_DE_LADO[id];
    const fundo = total > 1 ? n / (total - 1) : 0.6; // o primeiro (maior) fica atrás
    const tamanho = Math.min(1.35, Math.max(0.4, innerWidth / 1536)) * (0.88 + 0.22 * fundo);
    const casa = ((150 + comprimento * 47) * tamanho) / comprimento;
    const meia = (comprimento * casa) / 2;
    const teto = this.teto();
    const chega = suave((t - n * 70) / ENTRADA);
    const some = Math.max(0, (t - this.fim) / SAIDA);
    const coice = t > atira ? Math.exp(-(t - atira) / 170) * casa * 0.3 : 0;
    const parado = meia + innerWidth * (0.012 + (n % 2) * 0.05);
    const x = parado - (1 - chega) * (meia * 2 + parado) - coice - some ** 2 * meia * 1.6 + t * 0.004;
    return {
      id,
      casa,
      chega,
      alfa: 1 - Math.min(1, some),
      x: this.direita ? innerWidth - x : x,
      y: teto + (innerHeight - teto) * (total > 1 ? 0.28 + 0.65 * fundo : 0.6) + Math.sin(t / 420 + n * 1.7) * casa * 0.03,
      tomba: Math.sin(t / 510 + n) * 0.008 - (t > atira ? Math.exp(-(t - atira) / 240) * 0.035 : 0),
    };
  }

  /** De onde sai o tiro (ou o sinal, no caso de radar, sonar e satélite). */
  boca(n: number, t: number, deOnde: 'canhao' | 'antena' = 'canhao'): Ponto {
    const { id, casa, x, y } = this.lugar(n, t);
    return this.ponto(NAVIOS_DE_LADO[id][deOnde], x, y, casa);
  }

  private ponto(lugar: Parameters<typeof naImagem>[0], x: number, y: number, casa: number): Ponto {
    const p = naImagem(lugar);
    return { x: x + p.x * casa * (this.direita ? -1 : 1), y: y + p.y * casa };
  }

  desenhar(c: CanvasRenderingContext2D, t: number, treme: Ponto): void {
    // Um banco de névoa esconde o cais atrás dos navios.
    const forca = suave(t / ENTRADA) * (1 - Math.min(1, Math.max(0, (t - this.fim) / SAIDA)));
    c.save();
    c.translate(this.direita ? innerWidth : 0, innerHeight * 0.56);
    c.scale(innerWidth * 0.34, innerHeight * 0.72);
    const nevoa = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    nevoa.addColorStop(0, 'rgb(43 51 51 / 0.96)');
    nevoa.addColorStop(0.62, 'rgb(43 51 51 / 0.84)');
    nevoa.addColorStop(1, 'rgb(43 51 51 / 0)');
    c.globalAlpha = forca;
    c.fillStyle = nevoa;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
    for (const n of this.navios.keys()) {
      const { id, casa, chega, alfa, x: base, y: linha, tomba } = this.lugar(n, t);
      const img = imagem(id);
      if (!img || alfa <= 0) continue;
      const [x, y] = [base + treme.x, linha + treme.y];
      const { comprimento, chamines } = NAVIOS_DE_LADO[id];
      const frente = this.direita ? -1 : 1;
      // Sombra na água e esteira da chegada.
      c.globalAlpha = 0.42 * alfa;
      c.fillStyle = '#0f1516';
      c.beginPath();
      c.ellipse(x, y + casa * 0.16, comprimento * casa * 0.56, casa * 0.3, 0, 0, 7);
      c.fill();
      c.strokeStyle = '#cfd2c8';
      c.lineWidth = Math.max(1.5, casa * 0.035);
      for (let k = 0; k < 4; k++) {
        const onda = (t / 900 + k / 4) % 1;
        c.globalAlpha = alfa * (1 - onda) * (0.18 + 0.5 * (1 - chega));
        c.beginPath();
        c.ellipse(x - frente * comprimento * casa * 0.12 * onda, y + casa * 0.16, comprimento * casa * (0.5 + 0.12 * onda), casa * (0.26 + 0.2 * onda), 0, 0, 7);
        c.stroke();
      }
      for (const [k, chamine] of chamines.entries()) {
        fumegar(c, this.ponto(chamine, x, y, casa), casa * 0.62, t, n * 7 + k * 3, { nuvens: 6, dura: 1_900, alfa: 0.7 * alfa, vento: -1.5 * frente });
      }
      c.save();
      c.globalAlpha = alfa;
      c.translate(x, y);
      c.scale(frente, 1);
      c.rotate(tomba);
      const largura = (comprimento + PERFIL.folga) * casa;
      c.drawImage(img, -largura / 2, -PERFIL.acima * casa, largura, (PERFIL.acima + PERFIL.abaixo) * casa);
      c.restore();
    }
  }

  /** Clarão e fumaça de pólvora na boca do canhão; `rajada` repete o clarão. */
  disparar(c: CanvasRenderingContext2D, n: number, t: number, rajada: number): void {
    const { id, casa, alfa } = this.lugar(n, t);
    const idade = t - this.navios[n]!.atira;
    if (idade < 0 || alfa <= 0) return;
    const p = this.boca(n, t);
    const frente = this.direita ? -1 : 1;
    const dura = 1_500 + rajada;
    for (let k = 0; k < 11; k++) {
      const q = (idade - (k * rajada) / 11 - k * 12) / dura;
      if (q <= 0 || q >= 1) continue;
      const longe = suave(q * 1.6) * casa * (0.35 + acaso(k + n * 13) * 1.25);
      nuvem(c, { x: p.x + frente * longe, y: p.y - longe * (0.1 + acaso(k + 5) * 0.4) - q * casa * 0.55 }, casa * (0.4 + q * 1.15), 0.9 * alfa * (1 - q) ** 1.3, k, id !== 'fragata' || k % 2 === 0);
    }
    const tiros = 1 + Math.floor(rajada / 130);
    const daVez = idade % 130;
    if (Math.floor(idade / 130) >= tiros || daVez > 105) return;
    const f = 1 - daVez / 105;
    c.save();
    c.translate(p.x, p.y);
    const raio = casa * (1.1 + 0.5 * f);
    c.globalAlpha = 0.6 * f;
    const halo = c.createRadialGradient(0, 0, 0, 0, 0, raio);
    halo.addColorStop(0, '#ffcf7a');
    halo.addColorStop(1, 'transparent');
    c.fillStyle = halo;
    c.fillRect(-raio, -raio, raio * 2, raio * 2);
    // A mesma chama pintada da explosão, deitada para a frente do canhão.
    c.rotate((frente * Math.PI) / 2.2);
    c.scale(0.62, 1.15);
    c.globalAlpha = 1;
    desenharQuadro(c, EXPLOSAO, 3 + Math.floor((1 - f) * 4), { x: 0, y: casa * 0.08 }, casa * 2.5);
    c.restore();
  }
}

/** Avião visto de cima, apontado para onde voa. */
export function voarAviao(c: CanvasRenderingContext2D, p: Ponto, chao: Ponto, rumo: number, tamanho: number, alfa: number): void {
  const img = imagem('aviao');
  if (!img) return;
  c.globalAlpha = 0.3 * alfa;
  c.fillStyle = '#0f1516';
  c.beginPath();
  c.ellipse(chao.x, chao.y, tamanho * 0.38, tamanho * 0.14, 0, 0, 7);
  c.fill();
  c.save();
  c.globalAlpha = alfa;
  c.translate(p.x, p.y);
  c.rotate(rumo);
  c.scale(1, 0.78);
  c.drawImage(img, -tamanho / 2, -tamanho / 2, tamanho, tamanho);
  c.restore();
  c.globalAlpha = 1;
}

export type Tranco = { quando: number; forca: number; dura: number };

/** O tremor da tela em um instante, em pixels. */
export function tremor(trancos: readonly Tranco[], t: number): Ponto {
  let soma = 0;
  for (const { quando, forca, dura } of trancos) if (t >= quando && t < quando + dura) soma += forca * (1 - (t - quando) / dura) ** 2;
  soma = Math.min(24, soma);
  return { x: Math.sin(t * 0.083) * soma, y: Math.cos(t * 0.107) * soma * 0.8 };
}

export const semente = (casa: { l: number; c: number }): number => indice(casa);
