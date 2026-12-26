// Peças vistas de cima, pintadas por código. Provisório, como o cenário.

import { TAMANHOS, type PecaId } from '../regras/constantes';
import { esbocar, pincelar, sorteador } from './pintura';

const CASA = 26; // pixels do esboço por casa
const ESCALA = 2;
const prontas = new Map<string, string>();

function casco(c: CanvasRenderingContext2D, l: number, a: number, folga: number, cor: string, proa = 0.2): void {
  c.fillStyle = cor;
  c.beginPath();
  c.moveTo(folga + 2, folga + a * 0.08);
  c.lineTo(l * (1 - proa), folga);
  c.quadraticCurveTo(l - folga, a * 0.32, l - folga, a / 2);
  c.quadraticCurveTo(l - folga, a * 0.68, l * (1 - proa), a - folga);
  c.lineTo(folga + 2, a - folga - a * 0.08);
  c.closePath();
  c.fill();
}

function torre(c: CanvasRenderingContext2D, x: number, y: number, raio: number, cor: string, sentido = 1): void {
  c.strokeStyle = '#2a2520';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x, y - 2);
  c.lineTo(x + raio * 2.1 * sentido, y - 2);
  c.moveTo(x, y + 2);
  c.lineTo(x + raio * 2.1 * sentido, y + 2);
  c.stroke();
  c.fillStyle = cor;
  c.beginPath();
  c.arc(x, y, raio, 0, 7);
  c.fill();
}

function desenhar(c: CanvasRenderingContext2D, id: PecaId, l: number, a: number): void {
  const m = a / 2;
  const bloco = (x: number, y: number, w: number, h: number, cor: string) => {
    c.fillStyle = cor;
    c.fillRect(l * x, a * y, l * w, a * h);
  };
  switch (id) {
    case 'porta_avioes':
      casco(c, l, a, 2, '#38312b', 0.1);
      casco(c, l, a, 5, '#8d8272', 0.1);
      c.setLineDash([9, 6]);
      c.strokeStyle = '#e6dcc8';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(10, a * 0.36);
      c.lineTo(l - 12, a * 0.36);
      c.stroke();
      c.setLineDash([]);
      bloco(0.52, 0.68, 0.17, 0.2, '#4a4138');
      bloco(0.56, 0.72, 0.06, 0.12, '#c4622a');
      for (const x of [0.12, 0.22, 0.32, 0.8]) {
        bloco(x, 0.62, 0.055, 0.07, '#3a4a4a');
        bloco(x + 0.02, 0.55, 0.018, 0.21, '#3a4a4a');
      }
      return;
    case 'cruzador':
      casco(c, l, a, 4, '#2f2823');
      casco(c, l, a, 7, '#94523a');
      bloco(0.38, 0.32, 0.22, 0.36, '#cfc3ae');
      bloco(0.45, 0.38, 0.07, 0.24, '#4a4138');
      torre(c, l * 0.74, m, 4.5, '#6d6355');
      torre(c, l * 0.18, m, 4.5, '#6d6355', -1);
      return;
    case 'destroyer':
      casco(c, l, a, 5, '#26292a');
      casco(c, l, a, 8, '#687b7c');
      bloco(0.36, 0.35, 0.2, 0.3, '#cfc3ae');
      torre(c, l * 0.72, m, 3.5, '#3d4748');
      return;
    case 'fragata':
      casco(c, l, a, 5, '#282a22');
      casco(c, l, a, 8, '#7c8061');
      bloco(0.3, 0.36, 0.24, 0.28, '#cfc3ae');
      torre(c, l * 0.7, m, 3, '#4b4f3a');
      return;
    case 'submarino':
      c.fillStyle = '#17181a';
      c.beginPath();
      c.ellipse(l / 2, m, l / 2 - 3, a * 0.27, 0, 0, 7);
      c.fill();
      c.fillStyle = '#4b5356';
      c.beginPath();
      c.ellipse(l * 0.52, m - 1, l * 0.36, a * 0.12, 0, 0, 7);
      c.fill();
      bloco(0.52, 0.4, 0.14, 0.2, '#23282a');
      return;
    case 'corveta':
      casco(c, l, a, 5, '#2f2823', 0.3);
      casco(c, l, a, 8, '#b8ae9e', 0.3);
      bloco(0.26, 0.36, 0.26, 0.28, '#94523a');
      return;
    default:
      c.fillStyle = '#2f2823';
      c.beginPath();
      c.arc(l / 2, m, a * 0.34, 0, 7);
      c.fill();
      c.fillStyle = '#c4622a';
      c.beginPath();
      c.arc(l / 2, m, a * 0.26, 0, 7);
      c.fill();
      bloco(0.42, 0.42, 0.16, 0.16, '#e6dcc8');
  }
}

/** Imagem da peça deitada (proa à direita), como data URL. */
export function imagemDaPeca(id: PecaId, afundada = false): string {
  const tipo = id.startsWith('boia') ? 'boia_1' : id;
  const chave = `${tipo}${afundada}`;
  const pronta = prontas.get(chave);
  if (pronta) return pronta;

  const [largura, comprimento] = TAMANHOS[id];
  const l = comprimento * CASA;
  const a = largura * CASA;
  const r = sorteador(l * 31 + tipo.length);
  const base = esbocar(l, a, (c) => {
    desenhar(c, tipo, l, a);
    if (!afundada) return;
    // Destroços: escurece e abre rasgos que atravessam o casco.
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = 'rgb(22 19 15 / 0.62)';
    c.fillRect(0, 0, l, a);
    c.globalCompositeOperation = 'destination-out';
    c.lineWidth = 5;
    for (let x = CASA * 0.9; x < l - 8; x += CASA * (0.9 + r() * 0.5)) {
      c.beginPath();
      c.moveTo(x, -2);
      c.lineTo(x + (r() - 0.5) * 16, a / 2);
      c.lineTo(x + (r() - 0.5) * 16, a + 2);
      c.stroke();
    }
  });
  const tela = document.createElement('canvas');
  tela.width = l * ESCALA;
  tela.height = a * ESCALA;
  const c = tela.getContext('2d');
  if (!c || !base) return '';
  const area = largura * comprimento;
  pincelar(c, base, ESCALA, [[area * 60, 15, 8], [area * 240, 9, 3.5]], r, { contraste: 34 });
  const url = tela.toDataURL();
  prontas.set(chave, url);
  return url;
}

let agua = '';
export function imagemDaAgua(): string {
  if (agua) return agua;
  const r = sorteador(77);
  const base = esbocar(140, 140, (c) => {
    c.fillStyle = '#3b4142';
    c.fillRect(0, 0, 140, 140);
    for (let i = 0; i < 40; i++) {
      c.fillStyle = r() < 0.5 ? '#434a4a' : '#343a3b';
      c.beginPath();
      c.ellipse(r() * 140, r() * 140, 8 + r() * 24, 2 + r() * 5, 0, 0, 7);
      c.fill();
    }
  });
  const tela = document.createElement('canvas');
  tela.width = tela.height = 700;
  const c = tela.getContext('2d');
  if (!c || !base) return '';
  c.fillStyle = '#3b4142';
  c.fillRect(0, 0, 700, 700);
  pincelar(c, base, 5, [[500, 90, 22], [1600, 40, 9]], r, { contraste: 12 });
  agua = tela.toDataURL('image/webp', 0.85);
  return agua;
}
