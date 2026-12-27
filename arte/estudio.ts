import * as T from 'three';
import { MODELOS } from './modelos';
import { pintar } from './oleo';
import { porto } from './porto';
import { capitao } from './capitaes';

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

Object.assign(window, { fogo, peca, baia, agua, capitao, pronto: true });
