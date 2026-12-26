// Pinceladas: repinta um esboço simples com traços largos e depois finos.

export type Camada = readonly [quantidade: number, comprimento: number, espessura: number];

export function sorteador(semente: number): () => number {
  let a = semente;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function esbocar(
  largura: number,
  altura: number,
  desenhar: (c: CanvasRenderingContext2D) => void,
): ImageData | null {
  const tela = document.createElement('canvas');
  tela.width = largura;
  tela.height = altura;
  const c = tela.getContext('2d', { willReadFrequently: true });
  if (!c) return null;
  desenhar(c);
  return c.getImageData(0, 0, largura, altura);
}

export function pincelar(
  c: CanvasRenderingContext2D,
  base: ImageData,
  escala: number,
  camadas: readonly Camada[],
  r: () => number,
  { angulo = () => (r() - 0.5) * 0.7, contraste = 30 }: { angulo?: (y: number) => number; contraste?: number } = {},
): void {
  const largura = base.width * escala;
  const altura = base.height * escala;
  const cerdas = 4;
  c.lineCap = 'round';
  for (const [quantidade, comprimento, espessura] of camadas) {
    for (let i = 0; i < quantidade; i++) {
      const x = r() * largura;
      const y = r() * altura;
      const p = (Math.floor(y / escala) * base.width + Math.floor(x / escala)) * 4;
      if (base.data[p + 3]! < 128) continue; // fora do desenho
      const giro = angulo(y);
      const dx = (Math.cos(giro) * comprimento) / 2;
      const dy = (Math.sin(giro) * comprimento) / 2;
      for (let k = 0; k < cerdas; k++) {
        const luz = (r() - 0.5) * contraste;
        const desvio = (k / (cerdas - 1) - 0.5) * espessura;
        const ox = -Math.sin(giro) * desvio;
        const oy = Math.cos(giro) * desvio;
        c.strokeStyle = `rgba(${base.data[p]! + luz + 4},${base.data[p + 1]! + luz},${base.data[p + 2]! + luz - 3},0.72)`;
        c.lineWidth = espessura / cerdas + espessura * 0.05 + 0.5;
        c.beginPath();
        c.moveTo(x - dx + ox, y - dy + oy);
        c.quadraticCurveTo(x + ox * 1.6, y + oy * 1.6 + (r() - 0.5) * espessura * 0.5, x + dx + ox, y + dy + oy);
        c.stroke();
      }
    }
  }
}
