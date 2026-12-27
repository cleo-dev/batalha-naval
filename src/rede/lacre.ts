import type { Casa, Peca } from '../regras/pecas';

// SHA-256 síncrono (FIPS 180-4). A Web Crypto só oferece a versão assíncrona, o que deixaria a partida
// em estados intermediários ao salvar e retomar. Conferido contra a implementação do Node nos testes.

const K = new Uint32Array(64);
const INICIAL = new Uint32Array(8);
{
  const fracao = (x: number) => ((x - Math.floor(x)) * 2 ** 32) >>> 0;
  let n = 0;
  for (let p = 2; n < 64; p++) {
    let primo = true;
    for (let d = 2; d * d <= p; d++) if (p % d === 0) primo = false;
    if (!primo) continue;
    if (n < 8) INICIAL[n] = fracao(Math.sqrt(p));
    K[n++] = fracao(Math.cbrt(p));
  }
}

const giro = (x: number, n: number) => (x >>> n) | (x << (32 - n));

export function sha256(texto: string): string {
  const entrada = new TextEncoder().encode(texto);
  const total = Math.ceil((entrada.length + 9) / 64) * 64;
  const bytes = new Uint8Array(total);
  bytes.set(entrada);
  bytes[entrada.length] = 0x80;
  const vista = new DataView(bytes.buffer);
  vista.setUint32(total - 8, Math.floor(entrada.length / 2 ** 29));
  vista.setUint32(total - 4, (entrada.length * 8) >>> 0);

  const h = INICIAL.slice();
  const w = new Uint32Array(64);
  for (let bloco = 0; bloco < total; bloco += 64) {
    for (let i = 0; i < 16; i++) w[i] = vista.getUint32(bloco + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15]!;
      const b = w[i - 2]!;
      const s0 = giro(a, 7) ^ giro(a, 18) ^ (a >>> 3);
      const s1 = giro(b, 17) ^ giro(b, 19) ^ (b >>> 10);
      w[i] = w[i - 16]! + s0 + w[i - 7]! + s1;
    }
    let [a, b, c, d, e, f, g, x] = h as unknown as [number, number, number, number, number, number, number, number];
    for (let i = 0; i < 64; i++) {
      const s1 = giro(e, 6) ^ giro(e, 11) ^ giro(e, 25);
      const t1 = (x + s1 + ((e & f) ^ (~e & g)) + K[i]! + w[i]!) | 0;
      const s0 = giro(a, 2) ^ giro(a, 13) ^ giro(a, 22);
      const t2 = (s0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      [x, g, f, e, d, c, b, a] = [g, f, e, (d + t1) | 0, c, b, a, (t1 + t2) | 0];
    }
    [a, b, c, d, e, f, g, x].forEach((v, i) => (h[i] = h[i]! + v));
  }
  return Array.from(h, (v) => v.toString(16).padStart(8, '0')).join('');
}

/** 32 bytes do gerador seguro do navegador, em hexadecimal. */
export function segredoAleatorio(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function lacrarFrota(frota: readonly Peca[], sal: string): string {
  const canonica = [...frota]
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .map(({ id, l, c, o }) => ({ id, l, c, o }));
  return sha256(JSON.stringify(canonica) + sal);
}

/** O número secreto de quem defende em cada turno. Sai do sal já lacrado: não dá para escolher depois. */
export const numeroDoTurno = (sal: string, turno: number): string => sha256(`turno:${turno}:${sal}`);

/** O rival sabe que há um escudo, não onde; a posição é conferida no fim. */
export const lacrarEscudo = ({ l, c }: Casa, turno: number, sal: string): string =>
  sha256(`escudo:${turno}:${l}:${c}:${sal}`);

/** Sorteio que os dois lados repetem: nenhum conhece a semente inteira antes do ataque. */
export function acasoDe(semente: string): () => number {
  let bloco = '';
  let n = 0;
  return () => {
    if (n % 8 === 0) bloco = sha256(`${semente}:${n / 8}`);
    const inicio = (n++ % 8) * 8;
    return Number.parseInt(bloco.slice(inicio, inicio + 8), 16) / 2 ** 32;
  };
}
