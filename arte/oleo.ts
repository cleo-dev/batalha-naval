// Transforma um render em pintura: filtro de Kuwahara (manchas com borda nítida), relevo de pinceladas e contorno.

function valor(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function ruido(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y);
  const u = (x - i) ** 2 * (3 - 2 * (x - i)), v = (y - j) ** 2 * (3 - 2 * (y - j));
  const a = valor(i, j) + (valor(i + 1, j) - valor(i, j)) * u;
  return a + (valor(i, j + 1) + (valor(i + 1, j + 1) - valor(i, j + 1)) * u - a) * v;
}

export function pintar(img: ImageData, raio: number, { traco = 0.16, contorno = true, luz = 1 } = {}): ImageData {
  const { width: w, height: h, data: e } = img;
  const s = new ImageData(w, h);
  const d = s.data;
  // Somas acumuladas: o custo por ponto não depende do raio.
  const passo = w + 1;
  const soma = [0, 1, 2, 3, 4].map(() => new Float64Array(passo * (h + 1)));
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 4;
      const a = e[p + 3]! / 255;
      const [r, g, b] = [e[p]! * a, e[p + 1]! * a, e[p + 2]! * a];
      const brilho = (r + g + b) / 3;
      const q = (y + 1) * passo + x + 1;
      [r, g, b, a, brilho * brilho].forEach((v, k) => (soma[k]![q] = v + soma[k]![q - 1]! + soma[k]![q - passo]! - soma[k]![q - passo - 1]!));
    }
  const area = (k: number, x0: number, y0: number, x1: number, y1: number) => {
    const m = soma[k]!;
    return m[y1 * passo + x1]! - m[y0 * passo + x1]! - m[y1 * passo + x0]! + m[y0 * passo + x0]!;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 4;
      if (!e[p + 3]) continue;
      let menor = Infinity, cor = [0, 0, 0];
      for (const [ax, ay] of [[-raio, -raio], [0, -raio], [-raio, 0], [0, 0]] as const) {
        const x0 = Math.max(0, x + ax), y0 = Math.max(0, y + ay), x1 = Math.min(w, x + ax + raio + 1), y1 = Math.min(h, y + ay + raio + 1);
        const peso = area(3, x0, y0, x1, y1);
        if (peso < 0.5) continue;
        const c = [0, 1, 2].map((k) => area(k, x0, y0, x1, y1) / peso);
        const media = (c[0]! + c[1]! + c[2]!) / 3;
        const variancia = area(4, x0, y0, x1, y1) / peso - media * media;
        if (variancia < menor) { menor = variancia; cor = c; }
      }
      // Cerdas: ruído esticado, com direção que muda aos poucos.
      const ang = 0.5 + ruido(x / 90, y / 90) * 1.6;
      const u = x * Math.cos(ang) + y * Math.sin(ang), v = -x * Math.sin(ang) + y * Math.cos(ang);
      const relevo = (ruido(u / 22, v / 2.6) - ruido(u / 22, v / 2.6 + 0.6)) * 0.7 + (ruido(u / 14, v / 5) - 0.5) * 0.8;
      const f = 1 + relevo * traco * 2;
      const cinza = (cor[0]! + cor[1]! + cor[2]!) / 3;
      for (let k = 0; k < 3; k++) d[p + k] = (cinza + (cor[k]! - cinza) * 0.82) * f * luz + (k === 0 ? 3 : k === 2 ? -2 : 0);
      d[p + 3] = e[p + 3]!;
    }
  if (contorno) {
    const orig = d.slice();
    for (let y = 2; y < h - 2; y++)
      for (let x = 2; x < w - 2; x++) {
        const p = (y * w + x) * 4;
        if (orig[p + 3]! < 200) continue;
        const fora = Math.min(orig[p + 3 - 8]!, orig[p + 3 + 8]!, orig[p + 3 - w * 8]!, orig[p + 3 + w * 8]!);
        if (fora < 150) for (let k = 0; k < 3; k++) d[p + k] = orig[p + k]! * 0.42;
      }
  }
  return s;
}
