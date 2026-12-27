import * as T from 'three';
import { MODELOS, Obra } from './modelos';
import { pintar } from './oleo';
import { porto } from './porto';
import { PERFIL } from '../src/tela/perfil';

export const ESCALA = 96; // pixels por casa no arquivo final
const FOLGA_ISO = 1.7;
const FOLGA_TOPO = 0.7;

function luzes(cena: T.Scene, alcance: number): void {
  cena.add(new T.HemisphereLight('#aab4b4', '#4a3d30', 1.5));
  const sol = new T.DirectionalLight('#ffe2bd', 3.1);
  sol.position.set(-6, 11, 5);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  Object.assign(sol.shadow.camera, { left: -alcance, right: alcance, top: alcance, bottom: -alcance, far: 40 });
  sol.shadow.bias = -0.0006;
  sol.shadow.normalBias = 0.015;
  cena.add(sol);
  // Rebatida da água: clareia os costados voltados para quem olha.
  const rebatida = new T.DirectionalLight('#c3ccc6', 1.5);
  rebatida.position.set(7, 3, 8);
  cena.add(rebatida);
  const contraluz = new T.DirectionalLight('#e8772e', 0.8);
  contraluz.position.set(8, 3, -7);
  cena.add(contraluz);
}

export function camera(lado: number, vista: 'iso' | 'topo', proporcao = 1): T.OrthographicCamera {
  const m = lado / 2;
  const c = new T.OrthographicCamera(-m * proporcao, m * proporcao, m, -m, 0.1, 200);
  if (vista === 'iso') {
    // Elevação de 30 graus: a casa quadrada vira um losango 2:1, igual ao plano em CSS.
    const k = Math.cos(Math.PI / 6) / Math.SQRT2;
    c.position.set(60 * k, 60 * 0.5, 60 * k);
  } else {
    c.position.set(0, 60, 0);
    c.up.set(0, 0, -1);
  }
  c.lookAt(0, 0, 0);
  return c;
}

/** Espuma rente ao casco, para o navio assentar na água. */
function espuma(L: number, W: number, afundado: boolean): T.Mesh {
  const tela = document.createElement('canvas');
  tela.width = tela.height = 256;
  const g = tela.getContext('2d')!.createRadialGradient(128, 128, 60, 128, 128, 126);
  const cor = afundado ? '14,13,12' : '196,200,190';
  g.addColorStop(0, `rgba(${cor},${afundado ? 0.75 : 0.5})`);
  g.addColorStop(0.72, `rgba(${cor},${afundado ? 0.5 : 0.34})`);
  g.addColorStop(1, `rgba(${cor},0)`);
  const c = tela.getContext('2d')!;
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 256);
  const m = new T.Mesh(
    new T.PlaneGeometry(L * 1.02, W * (W > 1 ? 1.0 : 1.05)),
    new T.MeshBasicMaterial({ map: new T.CanvasTexture(tela), transparent: true, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = -0.02;
  return m;
}

function montar(id: string, afundado: boolean): { grupo: T.Group; planos: T.Plane[] } {
  const { criar, L, W } = MODELOS[id]!;
  const grupo = new T.Group();
  const mancha = espuma(L, W, afundado);
  mancha.name = 'mancha';
  grupo.add(mancha);
  const agua = new T.Plane(new T.Vector3(0, 1, 0), 0.015);
  if (!afundado) {
    const obra = criar().g;
    obra.traverse((o) => { if (o instanceof T.Mesh) (o.material as T.Material).clippingPlanes = [agua]; });
    grupo.add(obra);
    return { grupo, planos: [] };
  }
  // Destroços: o navio é cortado, cada pedaço tomba para um lado e afunda em parte.
  const cortes = L >= 5 ? [-L / 2 - 1, -L * 0.17, L * 0.19, L / 2 + 1] : L >= 2 ? [-L / 2 - 1, L * 0.03, L / 2 + 1] : [-2, 2];
  const poses = L >= 5 ? [[0.3, 0.13, -0.16], [-0.42, -0.05, -0.2], [0.36, -0.2, -0.12]] : L >= 2 ? [[0.42, 0.2, -0.1], [-0.48, -0.25, -0.08]] : [[0.75, 0, -0.16]];
  for (let i = 0; i < cortes.length - 1; i++) {
    const [a, b] = [cortes[i]!, cortes[i + 1]!];
    const [tomba, empina, desce] = poses[i]! as [number, number, number];
    const meio = (Math.max(a, -L / 2) + Math.min(b, L / 2)) / 2;
    const pivo = new T.Group();
    const obra = criar().g;
    obra.position.x = -meio;
    pivo.add(obra);
    pivo.position.set(meio * 0.97, desce, 0);
    pivo.rotation.set(tomba, 0, empina);
    grupo.add(pivo);
    pivo.userData.cortes = [a - meio, b - meio];
    obra.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      const m = o.material as T.MeshStandardMaterial;
      m.color.lerp(new T.Color('#1a1714'), 0.7);
      o.castShadow = false;
      m.userData.pivo = pivo;
    });
  }
  grupo.userData.agua = agua;
  return { grupo, planos: [agua] };
}

function cortar(grupo: T.Group): void {
  grupo.updateMatrixWorld(true);
  for (const pivo of grupo.children) {
    const c = pivo.userData.cortes as [number, number] | undefined;
    if (!c) continue;
    const planos = [
      new T.Plane(new T.Vector3(1, 0, 0), -c[0]).applyMatrix4(pivo.matrixWorld),
      new T.Plane(new T.Vector3(-1, 0, 0), c[1]).applyMatrix4(pivo.matrixWorld),
      grupo.userData.agua as T.Plane,
    ];
    pivo.traverse((o) => { if (o instanceof T.Mesh) (o.material as T.Material).clippingPlanes = planos; });
  }
}

let motor: T.WebGLRenderer | undefined;
export function fotografar(cena: T.Scene, cam: T.Camera, w: number, h: number): ImageData {
  motor ??= new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  motor.localClippingEnabled = true;
  motor.shadowMap.enabled = true;
  motor.toneMapping = T.ACESFilmicToneMapping;
  motor.toneMappingExposure = 1.05;
  motor.setPixelRatio(1);
  motor.setSize(w, h);
  motor.setClearColor(0, 0);
  motor.render(cena, cam);
  const t = document.createElement('canvas');
  t.width = w;
  t.height = h;
  const c = t.getContext('2d')!;
  c.drawImage(motor.domElement, 0, 0);
  return c.getImageData(0, 0, w, h);
}

export function exportar(img: ImageData, w: number, h: number, qualidade: number): string {
  const a = document.createElement('canvas');
  a.width = img.width;
  a.height = img.height;
  a.getContext('2d')!.putImageData(img, 0, 0);
  const b = document.createElement('canvas');
  b.width = w;
  b.height = h;
  const c = b.getContext('2d')!;
  c.imageSmoothingQuality = 'high';
  c.drawImage(a, 0, 0, w, h);
  return b.toDataURL('image/webp', qualidade);
}

/** vista: iso-h (comprimento ao longo das colunas), iso-v (ao longo das linhas) ou topo. */
function peca(id: string, vista: 'iso-h' | 'iso-v' | 'topo', afundado: boolean): string {
  const { L, W } = MODELOS[id]!;
  const iso = vista !== 'topo';
  const lado = iso ? (L + W) / Math.SQRT2 + FOLGA_ISO : L + FOLGA_TOPO;
  const cena = new T.Scene();
  luzes(cena, L);
  const { grupo } = montar(id, afundado);
  // Proa sempre voltada para quem olha: direita-baixo (h) ou esquerda-baixo (v).
  if (vista === 'iso-v') grupo.rotation.y = -Math.PI / 2;
  if (!iso) (grupo.getObjectByName('mancha') as T.Mesh<T.BufferGeometry, T.Material>).material.opacity = 0.45;
  cena.add(grupo);
  cortar(grupo);
  const final = Math.round(lado * ESCALA);
  const grande = Math.round(final * 1.5);
  return exportar(pintar(fotografar(cena, camera(lado, iso ? 'iso' : 'topo'), grande, grande), 3, { traco: 0.13, luz: afundado ? 0.62 : 1.06 }), final, final, 0.86);
}

/** Cenário de 60 x 40 casas, com o centro da imagem no centro do tabuleiro. */
function baia(): string {
  const cena = new T.Scene();
  luzes(cena, 38);
  cena.add(porto());
  const [w, h] = [2880, 1920];
  return exportar(pintar(fotografar(cena, camera(40, 'iso', 1.5), w, h), 4, { traco: 0.15, contorno: false }), w, h, 0.72);
}

/** Máscara da baía: vermelho onde se mexe (água e gelo), verde só na água, preto no que é terra firme. */
function mar(): string {
  const cena = new T.Scene();
  const p = porto();
  const cor = (c: string) => new T.MeshBasicMaterial({ color: c, toneMapped: false });
  const [agua, gelo, terra] = [cor('#ffff00'), cor('#ff0000'), cor('#000000')];
  for (const parte of p.children) {
    const m = parte === p.children[0] ? agua : parte.name === 'gelo' ? gelo : terra;
    parte.traverse((o) => { if (o instanceof T.Mesh) o.material = m; });
  }
  cena.add(p);
  return exportar(fotografar(cena, camera(40, 'iso', 1.5), 2160, 1440), 1440, 960, 0.8);
}

/** Água vista de cima, para a vista plana. */
function agua(): string {
  const cena = new T.Scene();
  luzes(cena, 20);
  const p = porto().children[0]!; // só o plano de água
  p.position.set(-30, 0, -30);
  cena.add(p);
  return exportar(pintar(fotografar(cena, camera(16, 'topo'), 900, 900), 5, { traco: 0.15, contorno: false }), 900, 900, 0.8);
}

/** Fogo e fumaça de um navio atingido. A casa atingida fica no pé da imagem. */
function fogo(): string {
  const [w, h] = [300, 420];
  const tela = document.createElement('canvas');
  [tela.width, tela.height] = [w, h];
  const c = tela.getContext('2d')!;
  let s = 71;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const bola = (x: number, y: number, raio: number, cor: string, alfa: number) => {
    const g = c.createRadialGradient(x - raio * 0.25, y - raio * 0.3, raio * 0.1, x, y, raio);
    g.addColorStop(0, cor);
    g.addColorStop(0.65, cor);
    g.addColorStop(1, 'transparent');
    c.globalAlpha = alfa;
    c.fillStyle = g;
    c.fillRect(x - raio, y - raio, raio * 2, raio * 2);
  };
  // A fumaça sobe torta, abre e clareia.
  for (let n = 0; n < 60; n++) {
    const t = n / 60;
    const x = w * 0.45 + Math.sin(t * 5) * 22 + t * 55 + (r() - 0.5) * 60 * (0.3 + t);
    const cinza = 30 + t * 62 + r() * 26;
    bola(x, h * 0.8 - t * h * 0.68, 22 + t * 34 + r() * 14, `rgb(${cinza + 6},${cinza},${cinza - 7})`, 0.85 * (1 - t) ** 0.8);
  }
  for (let n = 0; n < 34; n++) {
    const t = r();
    const cor = t < 0.35 ? '#ffd58a' : t < 0.7 ? '#ef7a2a' : '#a8390f';
    bola(w * 0.45 + (r() - 0.5) * 74 * (1 - t * 0.6), h * 0.86 - t * 92, 25 - t * 13, cor, 0.95);
  }
  return exportar(pintar(c.getImageData(0, 0, w, h), 4, { traco: 0.2, contorno: false }), 150, 210, 0.85);
}

/** Navio de lado, com a proa para a direita, para a cena de combate. */
function perfil(id: string): string {
  const { L } = MODELOS[id]!;
  const cena = new T.Scene();
  luzes(cena, L);
  const { grupo } = montar(id, false);
  cena.add(grupo);
  const { giro, altura, acima, abaixo, folga, escala } = PERFIL;
  const largura = L + folga;
  const cam = new T.OrthographicCamera(-largura / 2, largura / 2, acima, -abaixo, 0.1, 200);
  cam.position.set(60 * Math.sin(giro) * Math.cos(altura), 60 * Math.sin(altura), 60 * Math.cos(giro) * Math.cos(altura));
  cam.lookAt(0, 0, 0);
  const [w, h] = [Math.round(largura * escala), Math.round((acima + abaixo) * escala)];
  return exportar(pintar(fotografar(cena, cam, Math.round(w * 1.6), Math.round(h * 1.6)), 3, { traco: 0.13, luz: 1.08 }), w, h, 0.86);
}

/** Avião visto de cima, com o nariz para a direita. */
function aviao(): string {
  const cena = new T.Scene();
  luzes(cena, 2);
  const obra = new Obra();
  obra.aviao(0, 0, 0, 0, '#6d8a86');
  cena.add(obra.g);
  return exportar(pintar(fotografar(cena, camera(0.5, 'topo'), 320, 320), 3, { traco: 0.13, luz: 1.15 }), 160, 160, 0.88);
}

type Pincel = { bola(x: number, y: number, raio: number, cor: string, alfa: number): void; acaso(): number };

/** Folha de quadros pintados: a explosão, a coluna de água e as nuvens de fumaça. */
function folha(quadros: number, colunas: number, lado: number, raio: number, desenhar: (p: Pincel, t: number, n: number) => void): string {
  const grande = lado * 1.5;
  const linhas = Math.ceil(quadros / colunas);
  const tudo = document.createElement('canvas');
  [tudo.width, tudo.height] = [grande * colunas, grande * linhas];
  for (let n = 0; n < quadros; n++) {
    const tela = document.createElement('canvas');
    tela.width = tela.height = grande;
    const c = tela.getContext('2d')!;
    c.scale(grande, grande);
    let s = 71;
    const acaso = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const bola: Pincel['bola'] = (x, y, r, cor, alfa) => {
      if (r <= 0 || alfa <= 0) return;
      const g = c.createRadialGradient(x - r * 0.2, y - r * 0.25, r * 0.1, x, y, r);
      g.addColorStop(0, cor);
      g.addColorStop(0.5, cor);
      g.addColorStop(1, 'transparent');
      c.globalAlpha = Math.min(1, alfa);
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    };
    desenhar({ bola, acaso }, n / (quadros - 1), n);
    const img = pintar(c.getImageData(0, 0, grande, grande), raio, { traco: 0.22, contorno: false });
    tudo.getContext('2d')!.putImageData(img, (n % colunas) * grande, Math.floor(n / colunas) * grande);
  }
  return exportar(tudo.getContext('2d')!.getImageData(0, 0, tudo.width, tudo.height), lado * colunas, lado * linhas, 0.82);
}

const BRASA = [[255, 246, 214], [255, 214, 120], [247, 146, 48], [214, 84, 24], [120, 44, 18], [44, 32, 27]] as const;
function brasa(idade: number): string {
  const k = Math.min(4.999, Math.max(0, idade) * 5);
  const [a, b] = [BRASA[Math.floor(k)]!, BRASA[Math.floor(k) + 1]!];
  return `rgb(${a.map((v, i) => Math.round(v + (b[i]! - v) * (k % 1))).join(',')})`;
}

/** O chão da explosão fica a 78% da altura do quadro. */
const explosao = () =>
  folha(20, 5, 224, 3, ({ bola, acaso }, t) => {
    const abre = 1 - (1 - t) ** 3.2;
    // Fumaça que sobe e abre por trás do fogo.
    for (let n = 0; n < 130; n++) {
      const giro = Math.PI * (1 + acaso());
      const longe = Math.sqrt(acaso()) * 0.31 * abre;
      const cinza = 26 + acaso() * 40 + t * 46 - Math.sin(giro) * 16;
      const [x, y] = [0.5 + Math.cos(giro) * longe * 1.1, 0.72 + Math.sin(giro) * longe * 1.35 - t * 0.17];
      bola(x, y, (0.03 + acaso() * 0.07) * (0.6 + abre), `rgb(${cinza + 7},${cinza},${cinza - 7})`, t < 0.04 ? 0 : 0.62 * (1 - t) ** 0.75);
    }
    // Línguas de fogo: nascem brancas no meio e escurecem de fora para dentro.
    const fogos = Array.from({ length: 170 }, () => {
      const giro = Math.PI * (0.96 + acaso() * 1.08);
      const longe = acaso() ** 0.7;
      const lingua = 0.72 + 0.28 * Math.sin(giro * 7 + 1.3);
      return { x: 0.5 + Math.cos(giro) * longe * 0.29 * abre * lingua, y: 0.74 + Math.sin(giro) * longe * 0.4 * abre * lingua - t * 0.06, r: (0.022 + acaso() * 0.05) * (0.75 + abre * 0.6), idade: t * 1.45 + longe * 0.34 + acaso() * 0.14 };
    }).sort((a, b) => b.idade - a.idade);
    for (const f of fogos) bola(f.x, f.y, f.r * (1.15 - t * 0.5), brasa(f.idade), f.idade > 1.04 ? 0 : 0.95);
    if (t < 0.22) bola(0.5, 0.7, 0.2 * (1 - t * 2), '#fff6dc', 1 - t * 3.5);
    // Estilhaços em arco, com rastro.
    for (let n = 0; n < 20; n++) {
      const [vx, vy] = [(acaso() - 0.5) * 1.25, -0.6 - acaso() * 0.85];
      for (let k = 0; k < 4; k++) {
        const q = Math.max(0, t - k * 0.018);
        const [x, y] = [0.5 + vx * q, 0.72 + vy * q + 1.5 * q * q];
        if (y < 0.86 && t > 0.03) bola(x, y, 0.013 * (1 - k * 0.2), t < 0.45 ? '#ffb75e' : '#2a211b', (1 - t) * (1 - k * 0.2));
      }
    }
  });

/** O pé da coluna fica a 82% da altura do quadro. */
const coluna = () =>
  folha(12, 4, 192, 2, ({ bola, acaso }, t) => {
    const cores = ['#eee6d4', '#d3d6cc', '#a9b8b3', '#7f9496'];
    const solto = (1 - t) ** 0.6;
    // Névoa por trás, jato no meio e gotas que caem para os lados.
    for (let n = 0; n < 70; n++) {
      const k = acaso();
      const altura = Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.62) * 0.62 * k;
      bola(0.5 + (acaso() - 0.5) * (0.1 + 0.2 * (1 - k) + t * 0.12), 0.83 - altura + t * t * 0.14, 0.045 + 0.03 * (1 - k), cores[2 + (n % 2)]!, 0.3 * solto);
    }
    for (let n = 0; n < 420; n++) {
      const forca = acaso() ** 0.8;
      const [vx, vy] = [(acaso() + acaso() - 1) * 0.5 * (1.3 - forca), -(0.35 + forca * 1.95)];
      const [x, y] = [0.5 + vx * t * 1.25, 0.83 + vy * t * 0.95 + 1.9 * t * t];
      const r = 0.006 + acaso() * 0.012;
      if (y < 0.85) for (let k = 0; k < 3; k++) bola(x - vx * k * 0.012, y - vy * k * 0.014, r * (1 - k * 0.2), cores[n % 4]!, solto * (1 - k * 0.25));
    }
    for (let n = 0; n < 150; n++) {
      const giro = acaso() * Math.PI * 2;
      const longe = 0.03 + (0.24 + acaso() * 0.12) * t ** 0.7;
      bola(0.5 + Math.cos(giro) * longe, 0.84 + Math.sin(giro) * longe * 0.3, 0.01 + acaso() * 0.014, cores[n % 3]!, 0.75 * (1 - t));
    }
  });

/** Quatro nuvens escuras (incêndio) e quatro claras (pólvora). */
const fumaca = () =>
  folha(8, 4, 128, 3, ({ bola, acaso }, _t, n) => {
    for (let k = 0; k < n * 40; k++) acaso(); // cada nuvem com outra forma
    for (let k = 0; k < 30; k++) {
      const giro = acaso() * Math.PI * 2;
      const longe = Math.sqrt(acaso()) * 0.27;
      const tom = (n < 4 ? 38 : 142) + acaso() * 42 - Math.sin(giro) * 22;
      bola(0.5 + Math.cos(giro) * longe, 0.5 + Math.sin(giro) * longe * 0.85, 0.08 + acaso() * 0.09, `rgb(${tom + 8},${tom + 1},${tom - 8})`, 0.6);
    }
  });

Object.assign(window, { fogo, peca, baia, agua, mar, perfil, aviao, explosao, coluna, fumaca, pronto: true });
