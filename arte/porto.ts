// A baía em volta do tabuleiro. A grade ocupa x e z de -7 a 7; o cais fecha os dois lados do fundo.
import * as T from 'three';
import { MODELOS, Obra, tinta } from './modelos';

function sorteio(semente: number): () => number {
  let a = semente;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function agua(): T.Mesh {
  const m = tinta('#ffffff', { ferrugem: 0, neve: 0 });
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', /* glsl */ `#include <roughnessmap_fragment>
      vec2 q=vP.xz; vec2 o=vec2(q.x+q.y,q.x-q.y)*.707;
      float a1=fbm(vec3(o.x*1.5,o.y*.32,1.)), a2=fbm(vec3(o.x*3.6+a1*2.,o.y*.7,5.)), a3=fbm(vec3(q*.13,9.));
      vec3 ag=mix(vec3(.028,.045,.048),vec3(.075,.105,.105),a1*1.1);
      ag=mix(ag,vec3(.17,.2,.185),smoothstep(.56,.72,a2)*.55);
      ag=mix(ag,vec3(.10,.085,.06),smoothstep(.5,.75,a3)*.55);
      float beira=min(q.x+8.6,q.y+8.6);
      ag=mix(ag,vec3(.33,.32,.28),(1.-smoothstep(0.,1.1,beira+a2*.9-.35))*.8);
      diffuseColor.rgb=ag;`);
  };
  m.customProgramCacheKey = () => 'agua';
  const malha = new T.Mesh(new T.PlaneGeometry(120, 120), m);
  malha.rotation.x = -Math.PI / 2;
  malha.receiveShadow = true;
  return malha;
}

function telhado(o: Obra, x: number, y: number, z: number, w: number, h: number, d: number, cor: string): void {
  const f = new T.Shape([new T.Vector2(-d / 2 - 0.12, 0), new T.Vector2(d / 2 + 0.12, 0), new T.Vector2(0, h)]);
  const g = new T.ExtrudeGeometry(f, { depth: w + 0.2, bevelEnabled: false });
  g.translate(0, 0, -(w + 0.2) / 2);
  g.rotateY(Math.PI / 2);
  o.por(g, cor, x, y, z, { neve: 0, ferrugem: 0.4 });
  // Neve grossa em cada água do telhado
  const lado = Math.hypot(d / 2 + 0.12, h);
  for (const s of [1, -1]) {
    const n = o.por(new T.BoxGeometry(w * 0.94, 0.09, lado * 0.8), '#a9a296', x + 0.05 * s, y + h * 0.56, z + s * (d / 4), { neve: 0.9, ferrugem: 0.12 });
    n.rotation.x = s * Math.atan2(h, d / 2 + 0.12);
  }
}

const PAREDES = ['#5b4636', '#6a5a48', '#4c4a42', '#6b4031', '#54534a', '#73644f'];
const LUZ = new T.MeshBasicMaterial({ color: '#f08a3c' });

function predio(r: () => number, w: number, h: number, d: number): Obra {
  const o = new Obra();
  o.caixa(0, 0, 0, w, h, d, PAREDES[Math.floor(r() * PAREDES.length)]!);
  if (r() < 0.75) telhado(o, 0, h, 0, w, 0.5 + r() * 0.7, d, r() < 0.5 ? '#2e2a27' : '#54301f');
  else {
    o.caixa(0, h, 0, w + 0.1, 0.12, d + 0.1, '#a39b8c');
    o.cil(w * 0.2, h + 0.1, 0, 0.35, 0.7, '#4c4a42');
    o.por(new T.ConeGeometry(0.42, 0.35, 12), '#8f887b', w * 0.2, h + 0.98, 0);
  }
  o.cil(-w * 0.3, h, d * 0.15, 0.13, 1.3, '#3c3029');
  const andares = Math.max(1, Math.round(h / 0.85));
  for (let a = 0; a < andares; a++) {
    const y = 0.4 + a * 0.82;
    for (let x = -w / 2 + 0.4; x < w / 2 - 0.2; x += 0.62) janela(x, y, d / 2 + 0.01, false);
    for (let z = -d / 2 + 0.4; z < d / 2 - 0.2; z += 0.62) janela(w / 2 + 0.01, y, z, true);
  }
  function janela(x: number, y: number, z: number, deLado: boolean): void {
    const v = r();
    if (v < 0.12) return;
    const g = new T.BoxGeometry(deLado ? 0.03 : 0.27, 0.4, deLado ? 0.27 : 0.03);
    o.por(g, v > 0.86 ? LUZ : tinta(v < 0.3 ? '#7a7060' : '#15181a', { neve: 0 }), x, y + 0.2, z);
  }
  return o;
}

function guindaste(cor: string): Obra {
  const o = new Obra();
  for (const x of [-0.6, 0.6]) for (const z of [-0.6, 0.6]) o.vara([x, 0, z], [x * 0.5, 2.6, z * 0.5], 0.075, cor);
  for (const y of [0.8, 1.7]) {
    o.vara([-0.52, y, 0.52], [0.52, y, 0.52], 0.045, cor);
    o.vara([0.52, y, -0.52], [0.52, y, 0.52], 0.045, cor);
    o.vara([-0.52, y, 0.52], [0.45, y + 0.8, 0.45], 0.035, cor);
  }
  o.caixa(0, 2.6, 0, 1, 0.65, 0.8, cor);
  o.caixa(0.2, 2.85, 0.1, 0.65, 0.25, 0.65, '#15181a');
  for (const z of [-0.18, 0.18]) o.vara([0.3, 2.9, z], [3.4, 5.1, z * 0.3], 0.055, cor);
  for (let i = 0; i < 6; i++) {
    const [a, b] = [i / 6, (i + 1) / 6];
    const p = (t: number, s: number): [number, number, number] => [0.3 + 3.1 * t, 2.9 + 2.2 * t, s * (0.18 - 0.12 * t)];
    o.vara(p(a, 1), p(b, -1), 0.03, cor);
  }
  o.vara([0, 3.2, 0], [0, 4.3, 0], 0.06, cor);
  o.vara([0, 4.3, 0], [3.3, 5.05, 0], 0.018, '#1c1a18');
  o.vara([3.35, 5.05, 0], [3.35, 2.3, 0], 0.018, '#1c1a18');
  o.caixa(3.35, 2.1, 0, 0.2, 0.22, 0.2, '#1c1a18');
  return o;
}

export function porto(): T.Group {
  const r = sorteio(20);
  const g = new T.Group();
  g.add(agua());
  const por = (o: Obra, x: number, y: number, z: number, giro = 0, escala = 1) => {
    o.g.position.set(x, y, z);
    o.g.rotation.y = giro;
    o.g.scale.setScalar(escala);
    g.add(o.g);
  };

  // Cais em L, com parede de pedra, defensas de pneu, cabeços e neve com lama por cima
  const cais = new Obra();
  const chao = { neve: 0.95, ferrugem: 0.25 };
  cais.por(new T.BoxGeometry(40, 1.4, 80), '#4f463b', -28.6, 0, 11, chao);
  cais.por(new T.BoxGeometry(80, 1.4, 40), '#4f463b', 31, 0, -28.6, chao);
  cais.por(new T.BoxGeometry(0.5, 0.18, 80), '#8a8172', -8.8, 0.72, 31.4, chao);
  cais.por(new T.BoxGeometry(80, 0.18, 0.5), '#8a8172', 31.2, 0.72, -8.8, chao);
  for (let i = -6; i < 26; i += 2.2) {
    for (const [x, z, giro] of [[-8.56, i, Math.PI / 2], [i, -8.56, 0]] as const) {
      cais.por(new T.TorusGeometry(0.2, 0.08, 8, 16), '#171615', x, 0.32, z).rotation.y = giro;
    }
    cais.cil(-9.1, 0.8, i + 1, 0.09, 0.22, '#1f1d1b', 0.13);
    cais.cil(i + 1, 0.8, -9.1, 0.09, 0.22, '#1f1d1b', 0.13);
  }
  // Trilhos ao longo dos dois lados
  for (const k of [-10, -10.5]) {
    cais.caixa(k, 0.7, 14, 0.05, 0.05, 48, '#6d3f27');
    cais.caixa(14, 0.7, k, 48, 0.05, 0.05, '#6d3f27');
  }
  for (let i = -8; i < 30; i += 0.7) {
    cais.caixa(-10.25, 0.68, i, 0.8, 0.04, 0.16, '#33271e');
    cais.caixa(i, 0.68, -10.25, 0.16, 0.04, 0.8, '#33271e');
  }
  // Carga: caixotes, tambores e montes de neve suja
  for (let i = 0; i < 70; i++) {
    const ao = -7 + r() * 34;
    const fora = -9.4 - r() * 0.3 - (r() < 0.4 ? 2 : 0);
    const [x, z] = i % 2 ? [fora, ao] : [ao, fora];
    const t = 0.25 + r() * 0.35;
    if (r() < 0.45) cais.caixa(x, 0.7, z, t, t, t, ['#7a5a38', '#5a4632', '#8a4a2a'][Math.floor(r() * 3)]!).rotation.y = r();
    else if (r() < 0.5) cais.cil(x, 0.7, z, 0.15, 0.42, ['#8a3f22', '#3f5f5f', '#4c4a42'][Math.floor(r() * 3)]!);
    else cais.por(new T.SphereGeometry(t * 1.5, 10, 6), '#a39c8f', x, 0.62, z, { neve: 0.8, ferrugem: 0.2 }).scale.y = 0.45;
  }
  g.add(cais.g);

  // Casario em fileiras, mais alto ao fundo
  for (let fila = 0; fila < 5; fila++) {
    const recuo = 13 + fila * 4.4;
    for (let ao = -recuo - 3; ao < 34; ) {
      const w = 2.2 + r() * 2.4;
      const d = 2.2 + r() * 1.1;
      const h = 1.3 + r() * 1.6 + fila * 0.5;
      if (r() < 0.9 && ao > -recuo + 2) por(predio(r, w, h, d), ao + w / 2, 0.7, -recuo, (r() - 0.5) * 0.08);
      if (r() < 0.9 && ao > -recuo + 1) por(predio(r, d, h, w), -recuo, 0.7, ao + w / 2, (r() - 0.5) * 0.08);
      ao += w + 0.25 + (r() < 0.22 ? 1.6 : 0);
    }
  }
  // Igreja na esquina, marco da cidade
  const igreja = new Obra();
  igreja.caixa(0, 0, 0, 1.8, 5, 1.8, '#6a5a48');
  igreja.caixa(0, 5, 0, 2, 0.18, 2, '#a39b8c');
  igreja.por(new T.ConeGeometry(1.3, 2.8, 4), '#2f4a48', 0, 6.55, 0).rotation.y = Math.PI / 4;
  igreja.vara([0, 7.9, 0], [0, 8.8, 0], 0.05, '#1c1a18');
  igreja.vara([-0.2, 8.5, 0.2], [0.2, 8.5, -0.2], 0.05, '#1c1a18');
  for (const [x, z] of [[0.91, 0], [0, 0.91]] as const) igreja.por(new T.BoxGeometry(x ? 0.03 : 0.6, 1.1, z ? 0.03 : 0.6), LUZ, x, 4, z);
  por(igreja, -12.6, 0.7, -12.6);

  por(guindaste('#a3502a'), -11.6, 0.7, 3.5, 0.15);
  por(guindaste('#3f6664'), 6.5, 0.7, -11.6, -Math.PI / 2 - 0.3);
  por(guindaste('#5a5548'), 17, 0.7, -11.4, -Math.PI / 2 + 0.25, 1.1);
  por(guindaste('#a3502a'), -11.4, 0.7, 15, 0.3, 1.1);

  // Barcos atracados fora da grade
  por(MODELOS.corveta!.criar(), 13, 0, -7.75, 0, 1.4);
  por(MODELOS.fragata!.criar(), -7.75, 0, 13, -Math.PI / 2, 1.2);
  por(MODELOS.corveta!.criar(), 18, 0, -7.7, Math.PI, 1.2);

  // Placas de gelo: contornam a grade e se adensam para fora
  const gelo = new Obra();
  for (let i = 0; i < 420; i++) {
    const [x, z] = [-8 + r() * 42, -8 + r() * 42];
    const dist = Math.max(x, z);
    if (dist < 7.9 || r() > (dist - 6) / 13) continue;
    const t = 0.25 + r() * 0.9;
    const lados = 5 + Math.floor(r() * 3);
    const f = new T.Shape(Array.from({ length: lados }, (_, k) => {
      const a = (k / lados) * Math.PI * 2;
      const raio = t * (0.7 + r() * 0.45);
      return new T.Vector2(Math.cos(a) * raio, Math.sin(a) * raio * 0.8);
    }));
    const geo = new T.ExtrudeGeometry(f, { depth: 0.09, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    gelo.por(geo, r() < 0.3 ? '#8f8a80' : '#b3ada0', x, -0.01, z, { neve: 0.8, ferrugem: 0.12 }).rotation.y = r() * 3;
  }
  gelo.g.name = 'gelo';
  g.add(gelo.g);

  // Píer quebrado na esquerda e farol na direita, para fechar a composição
  const pier = new Obra();
  for (let i = 0; i < 9; i++) {
    if (i === 6) continue;
    pier.caixa(-8 + i * 0.85, 0.32, 18, 0.72, 0.09, 1.3, '#5a4632');
    for (const z of [17.5, 18.5]) pier.cil(-8 + i * 0.85, -0.2, z, 0.07, 0.9, '#33271e');
  }
  g.add(pier.g);
  const farol = new Obra();
  farol.cil(0, -0.2, 0, 1.5, 0.7, '#5c5a52', 1.2, 9);
  farol.cil(0, 0.5, 0, 0.55, 1.1, '#c9c0ad', 0.49);
  farol.cil(0, 1.6, 0, 0.49, 0.9, '#a3502a', 0.43);
  farol.cil(0, 2.5, 0, 0.43, 0.9, '#c9c0ad', 0.37);
  farol.cil(0, 3.4, 0, 0.55, 0.1, '#1f1d1b');
  farol.por(new T.CylinderGeometry(0.25, 0.25, 0.45, 10), LUZ, 0, 3.72, 0);
  farol.por(new T.ConeGeometry(0.42, 0.4, 10), '#2f4a48', 0, 4.12, 0);
  por(farol, 19, 0, 1.5);
  return g;
}
