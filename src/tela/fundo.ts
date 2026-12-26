// Cenário provisório: desenha um porto em formas simples e o repinta em pinceladas.
// Será trocado pela arte definitiva (docs/02-experiencia.md, seção 10).

import { esbocar, pincelar, sorteador } from './pintura';

const LARGURA = 1600;
const ALTURA = 900;
const ESCALA = 5;

function desenharPorto(c: CanvasRenderingContext2D, l: number, a: number, r: () => number): void {
  const horizonte = a * 0.46;
  const ceu = c.createLinearGradient(0, 0, 0, horizonte);
  ceu.addColorStop(0, '#3a352f');
  ceu.addColorStop(0.65, '#6f6759');
  ceu.addColorStop(1, '#a3917a');
  c.fillStyle = ceu;
  c.fillRect(0, 0, l, horizonte);

  for (let x = 0; x < l; ) {
    const largura = 6 + r() * 16;
    const altura = a * (0.05 + r() * 0.15);
    c.fillStyle = ['#4b443b', '#564d42', '#3f3a34', '#5d5145'][Math.floor(r() * 4)]!;
    c.fillRect(x, horizonte - altura, largura + 1, altura);
    if (r() < 0.3) {
      c.fillStyle = r() < 0.7 ? '#c0692f' : '#3f7f79';
      c.fillRect(x + largura * 0.4, horizonte - altura * 0.6, 2, 2);
    }
    x += largura;
  }

  c.strokeStyle = '#2b2723';
  for (const [x, h, lado] of [[0.13, 0.33, 1], [0.7, 0.38, -1], [0.88, 0.28, -1]] as const) {
    const px = l * x;
    const topo = horizonte - a * h;
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(px, horizonte);
    c.lineTo(px, topo);
    c.moveTo(px - lado * 10, topo + 8);
    c.lineTo(px + lado * 44, topo + 2);
    c.stroke();
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(px + lado * 38, topo + 2);
    c.lineTo(px + lado * 38, topo + 26);
    c.stroke();
  }

  const agua = c.createLinearGradient(0, horizonte, 0, a);
  agua.addColorStop(0, '#7d776a');
  agua.addColorStop(0.25, '#4d5352');
  agua.addColorStop(1, '#2b3031');
  c.fillStyle = agua;
  c.fillRect(0, horizonte, l, a - horizonte);

  c.fillStyle = '#322b26';
  c.beginPath();
  c.moveTo(l * 0.56, horizonte + a * 0.14);
  c.lineTo(l * 0.93, horizonte + a * 0.11);
  c.lineTo(l * 0.89, horizonte + a * 0.2);
  c.lineTo(l * 0.6, horizonte + a * 0.21);
  c.fill();
  c.fillStyle = '#6a4632';
  c.fillRect(l * 0.7, horizonte + a * 0.03, l * 0.1, a * 0.1);
  c.fillRect(l * 0.75, horizonte - a * 0.05, l * 0.025, a * 0.09);

  for (let i = 0; i < 26; i++) {
    c.fillStyle = ['#b8ae9e', '#94897a', '#584a3c'][Math.floor(r() * 3)]!;
    c.beginPath();
    c.ellipse(r() * l, a * (0.86 + r() * 0.16), 8 + r() * 26, 2 + r() * 5, 0, 0, 7);
    c.fill();
  }
}

export function pintarFundo(tela: HTMLCanvasElement): void {
  const c = tela.getContext('2d');
  if (!c) return;
  tela.width = LARGURA;
  tela.height = ALTURA;

  const r = sorteador(1914);
  const l = LARGURA / ESCALA;
  const a = ALTURA / ESCALA;
  const base = esbocar(l, a, (esboco) => desenharPorto(esboco, l, a, r));
  if (!base) return;

  c.fillStyle = '#3a352f';
  c.fillRect(0, 0, LARGURA, ALTURA);
  const camadas = [
    [900, 130, 34],
    [2600, 64, 15],
    [5200, 30, 7],
  ] as const;
  pincelar(c, base, ESCALA, camadas, r, {
    // Os prédios são pintados de pé; céu e água, deitados.
    angulo: (y) => (y > ALTURA * 0.2 && y < ALTURA * 0.46 && r() < 0.55 ? Math.PI / 2 : 0) + (r() - 0.5) * 0.7,
  });
}
