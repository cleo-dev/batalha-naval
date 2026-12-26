// Cenário provisório: desenha um porto em formas simples e o repinta em pinceladas.
// Será trocado pela arte definitiva (docs/02-experiencia.md, seção 10).

const LARGURA = 1600;
const ALTURA = 900;
const ESCALA = 5;

function sorteador(semente: number): () => number {
  let a = semente;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function esboco(l: number, a: number, r: () => number): ImageData | null {
  const tela = document.createElement('canvas');
  tela.width = l;
  tela.height = a;
  const c = tela.getContext('2d', { willReadFrequently: true });
  if (!c) return null;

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
  return c.getImageData(0, 0, l, a);
}

export function pintarFundo(tela: HTMLCanvasElement): void {
  const c = tela.getContext('2d');
  if (!c) return;
  tela.width = LARGURA;
  tela.height = ALTURA;

  const r = sorteador(1914);
  const base = esboco(LARGURA / ESCALA, ALTURA / ESCALA, r);
  if (!base) return;

  c.fillStyle = '#3a352f';
  c.fillRect(0, 0, LARGURA, ALTURA);
  c.lineCap = 'round';

  // Das pinceladas largas às finas, como em uma pintura de verdade.
  for (const [quantidade, comprimento, espessura] of [
    [900, 130, 34],
    [2600, 64, 15],
    [5200, 30, 7],
  ] as const) {
    for (let i = 0; i < quantidade; i++) {
      const x = r() * LARGURA;
      const y = r() * ALTURA;
      const p = (Math.floor(y / ESCALA) * base.width + Math.floor(x / ESCALA)) * 4;
      const emPe = y > ALTURA * 0.2 && y < ALTURA * 0.46 && r() < 0.55;
      const angulo = (emPe ? Math.PI / 2 : 0) + (r() - 0.5) * 0.7;
      const dx = (Math.cos(angulo) * comprimento) / 2;
      const dy = (Math.sin(angulo) * comprimento) / 2;
      const cerdas = 4;
      for (let k = 0; k < cerdas; k++) {
        const luz = (r() - 0.5) * 30;
        const desvio = (k / (cerdas - 1) - 0.5) * espessura;
        const ox = -Math.sin(angulo) * desvio;
        const oy = Math.cos(angulo) * desvio;
        c.strokeStyle = `rgba(${base.data[p]! + luz + 4},${base.data[p + 1]! + luz},${base.data[p + 2]! + luz - 3},0.72)`;
        c.lineWidth = espessura / cerdas + 1.5;
        c.beginPath();
        c.moveTo(x - dx + ox, y - dy + oy);
        c.quadraticCurveTo(x + ox * 1.6, y + oy * 1.6 + (r() - 0.5) * 8, x + dx + ox, y + dy + oy);
        c.stroke();
      }
    }
  }
}
