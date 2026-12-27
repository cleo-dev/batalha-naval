// Modelos 3D das peças. 1 unidade = 1 casa; proa em +X; y = 0 é a linha d'água.
import * as T from 'three';

const RUIDO = /* glsl */ `
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return n3(p)*.5+n3(p*2.1)*.3+n3(p*4.3)*.2;}`;

type Acabamento = { ferrugem?: number; neve?: number };

/** Material fosco com ferrugem escorrida e neve suja nas faces de cima. */
export function tinta(cor: string, { ferrugem = 0.5, neve = 0.45 }: Acabamento = {}): T.MeshStandardMaterial {
  const m = new T.MeshStandardMaterial({ color: cor, roughness: 0.92, metalness: 0, side: T.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vN2;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvP=(modelMatrix*vec4(transformed,1.)).xyz; vN2=normalize(mat3(modelMatrix)*objectNormal);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vP; varying vec3 vN2;${RUIDO}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float suj=fbm(vP*vec3(5.,2.,5.));
        diffuseColor.rgb*=.72+.55*suj;
        float esc=fbm(vec3(vP.x*9.,vP.y*1.6,vP.z*9.)+7.);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.13,.05),smoothstep(.56,.74,esc)*${ferrugem.toFixed(2)}*(1.-abs(vN2.y)*.6));
        float nv=smoothstep(.55,.68,fbm(vP*3.1+20.))*step(.75,vN2.y)*${neve.toFixed(2)};
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.63,.57),nv);`);
  };
  m.customProgramCacheKey = () => `${ferrugem}/${neve}`;
  return m;
}

class Obra {
  readonly g = new T.Group();
  por(geo: T.BufferGeometry, cor: string | T.Material, x = 0, y = 0, z = 0, a?: Acabamento): T.Mesh {
    const malha = new T.Mesh(geo, typeof cor === 'string' ? tinta(cor, a) : cor);
    malha.position.set(x, y, z);
    malha.castShadow = malha.receiveShadow = true;
    this.g.add(malha);
    return malha;
  }
  /** Caixa apoiada em y, com o topo mais estreito quando `afina` > 0. */
  caixa(x: number, y: number, z: number, w: number, h: number, d: number, cor: string, afina = 0): T.Mesh {
    const geo = new T.BoxGeometry(w, h, d);
    if (afina) {
      const p = geo.attributes.position!;
      for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * (1 - afina), p.getY(i), p.getZ(i) * (1 - afina));
      geo.computeVertexNormals();
    }
    return this.por(geo, cor, x, y + h / 2, z);
  }
  cil(x: number, y: number, z: number, r: number, h: number, cor: string, topo = r, lados = 14): T.Mesh {
    return this.por(new T.CylinderGeometry(topo, r, h, lados), cor, x, y + h / 2, z);
  }
  vara(de: [number, number, number], ate: [number, number, number], r: number, cor: string): T.Mesh {
    const a = new T.Vector3(...de);
    const b = new T.Vector3(...ate);
    const m = this.por(new T.CylinderGeometry(r, r, a.distanceTo(b), 7), cor);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    return m;
  }
  /** Torre com canos apontando para sentido (+1 proa, -1 popa). */
  torre(x: number, y: number, z: number, e: number, sentido: number, canos: number, cor: string): void {
    this.cil(x, y, z, 0.17 * e, 0.05 * e, '#2c2926');
    const geo = new T.CylinderGeometry(0.13 * e, 0.17 * e, 0.13 * e, 6);
    this.por(geo, cor, x, y + 0.11 * e, z).rotation.y = Math.PI / 6;
    for (let i = 0; i < canos; i++) {
      const dz = (i - (canos - 1) / 2) * 0.085 * e;
      this.vara([x + 0.08 * e * sentido, y + 0.12 * e, z + dz], [x + 0.5 * e * sentido, y + 0.2 * e, z + dz], 0.021 * e, '#24211e');
    }
  }
  mastro(x: number, y: number, h: number, cor = '#2e2a26'): void {
    this.vara([x, y, 0], [x, y + h, 0], 0.018, cor);
    this.vara([x - 0.09, y, 0.07], [x, y + h * 0.75, 0], 0.012, cor);
    this.vara([x - 0.09, y, -0.07], [x, y + h * 0.75, 0], 0.012, cor);
    for (const [k, l] of [[0.55, 0.17], [0.75, 0.12]] as const) this.vara([x, y + h * k, -l], [x, y + h * k, l], 0.012, cor);
    this.caixa(x + 0.02, y + h * 0.84, 0, 0.03, 0.07, 0.2, '#6b6558');
  }
  chamine(x: number, y: number, h: number, r: number, cor: string, faixa: string): void {
    this.cil(x, y, 0, r, h, cor, r * 0.88).scale.x = 1.35;
    this.cil(x, y + h * 0.66, 0, r * 0.97, h * 0.18, faixa, r * 0.94).scale.x = 1.37;
    this.cil(x, y + h, 0, r * 0.9, 0.03, '#191715').scale.x = 1.38;
  }
  janelas(x: number, y: number, w: number, d: number): void {
    this.caixa(x, y, 0, w + 0.012, 0.045, d + 0.012, '#1b2526');
  }
  casco(o: { L: number; W: number; H: number; proa?: number; popa?: number; ergue?: number; cor: string; fundo?: string; conves: string }): (t: number) => number {
    const { L, W, H, proa = 0.36, popa = 0.14, ergue = 0.55, cor, fundo = '#5a2a1d', conves } = o;
    const N = 36;
    const meia = (t: number) => {
      const v = t < popa ? 0.7 + 0.3 * Math.sin((t / popa) * (Math.PI / 2)) : 1;
      const u = Math.max(0, (t - (1 - proa)) / proa);
      return (W / 2) * v * (1 - u ** 2.1);
    };
    const topo = (t: number) => H * (1 + ergue * Math.max(0, (t - 0.45) / 0.55) ** 2);
    const px = (t: number, k: number) => (t - 0.5) * L * (1 - (1 - k) * (t > 0.5 ? 0.09 : 0.03));
    // Anel em altura relativa k: mais estreito perto da água.
    const anel = (t: number, k: number, lado: number): [number, number, number] => [px(t, k), topo(t) * k, lado * meia(t) * (0.74 + 0.26 * Math.max(0, k) ** 0.7)];
    const tiras = (ka: number, kb: number) => {
      const v: number[] = [];
      for (const lado of [1, -1])
        for (let i = 0; i < N; i++) {
          const [a, b, c, d] = [anel(i / N, ka, lado), anel((i + 1) / N, ka, lado), anel((i + 1) / N, kb, lado), anel(i / N, kb, lado)];
          v.push(...(lado > 0 ? [...a, ...b, ...c, ...a, ...c, ...d] : [...a, ...c, ...b, ...a, ...d, ...c]));
        }
      const [e, f, g, h] = [anel(0, ka, 1), anel(0, kb, 1), anel(0, kb, -1), anel(0, ka, -1)];
      v.push(...e, ...f, ...g, ...e, ...g, ...h);
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(v, 3));
      geo.computeVertexNormals();
      return geo;
    };
    this.por(tiras(-0.2, 0.22), fundo, 0, 0, 0, { ferrugem: 0.7 });
    this.por(tiras(0.22, 0.86), cor);
    this.por(tiras(0.86, 1), '#cfc6b4', 0, 0, 0, { ferrugem: 0.8 }); // borda clara: desenha a silhueta
    const v: number[] = [];
    for (let i = 0; i < N; i++) {
      const p = (t: number, lado: number) => [px(t, 1), topo(t) * 0.9, lado * Math.max(0, meia(t) - 0.02)];
      const [a, b, c, d] = [p(i / N, 1), p((i + 1) / N, 1), p((i + 1) / N, -1), p(i / N, -1)] as [number[], number[], number[], number[]];
      v.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(v, 3));
    geo.computeVertexNormals();
    this.por(geo, conves, 0, 0, 0, { neve: 0.6, ferrugem: 0.2 });
    return (x: number) => topo(x / L + 0.5) * 0.9;
  }
  bote(x: number, y: number, z: number): void {
    const m = this.por(new T.CapsuleGeometry(0.035, 0.13, 3, 8), '#b8622f', x, y, z);
    m.rotation.z = Math.PI / 2;
  }
  aviao(x: number, y: number, z: number, giro: number, cor: string): void {
    const a = new Obra();
    a.vara([-0.17, 0.05, 0], [0.18, 0.05, 0], 0.03, cor);
    a.caixa(0.03, 0.05, 0, 0.09, 0.015, 0.4, cor);
    a.caixa(-0.15, 0.05, 0, 0.05, 0.015, 0.17, cor);
    a.caixa(-0.15, 0.05, 0, 0.06, 0.1, 0.012, cor);
    a.caixa(0.07, 0.07, 0, 0.07, 0.03, 0.03, '#1b2526');
    a.g.position.set(x, y, z);
    a.g.rotation.y = giro;
    this.g.add(a.g);
  }
}

function portaAvioes(): Obra {
  const o = new Obra();
  o.casco({ L: 5.6, W: 1.25, H: 0.42, proa: 0.24, ergue: 0.1, cor: '#5c5a52', conves: '#3a3733' });
  const forma = new T.Shape(
    ([[-2.85, -0.62], [-2.7, -0.72], [1.2, -0.72], [2.1, -0.52], [2.85, -0.42], [2.9, 0.3], [2.5, 0.5], [1.5, 0.62], [0.9, 0.86], [-1.9, 0.86], [-2.3, 0.62], [-2.85, 0.6]] as const).map(([x, y]) => new T.Vector2(x, y)),
  );
  const pista = new T.ExtrudeGeometry(forma, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.02, bevelSegments: 1 });
  pista.rotateX(-Math.PI / 2);
  o.por(pista, '#6f6a5f', 0, 0.42, 0, { neve: 0.7, ferrugem: 0.25 });
  const y = 0.545;
  for (let x = -2.5; x < 2.6; x += 0.42) o.caixa(x, y, -0.12, 0.24, 0.006, 0.05, '#e2d8c2');
  for (const z of [-0.4, 0.2]) o.caixa(0.05, y, z, 5.2, 0.005, 0.022, '#c98a4a');
  for (const x of [-1.5, 1.55]) o.caixa(x, y, -0.53, 0.5, 0.012, 0.3, '#48443d');
  // Ilha de comando
  o.caixa(0.15, y, 0.56, 1.05, 0.26, 0.3, '#7d776a');
  o.caixa(0.22, y + 0.26, 0.56, 0.72, 0.2, 0.26, '#8d8676', 0.08);
  o.caixa(0.34, y + 0.46, 0.56, 0.4, 0.16, 0.24, '#7d776a', 0.1);
  o.caixa(0.36, y + 0.5, 0.56, 0.4, 0.05, 0.25, '#1b2526');
  o.caixa(0.25, y + 0.33, 0.56, 0.71, 0.045, 0.268, '#1b2526');
  const antes = o.g.children.length;
  o.mastro(0.25, y + 0.62, 0.6);
  o.chamine(-0.16, y + 0.24, 0.36, 0.09, '#5c5a52', '#c4622a');
  for (const m of o.g.children.slice(antes)) m.position.z += 0.56;
  for (const [x, z, g] of [[-2.35, 0.3, 0.5], [-1.95, 0.42, 0.5], [-1.55, 0.5, 0.5], [-1.15, 0.52, 0.5], [1.3, 0.4, 0.9], [1.72, 0.32, 0.9], [2.15, -0.12, 0]] as const) o.aviao(x, y, z, g, '#3d5a5b');
  for (const [x, z] of [[-2.55, -0.62], [2.5, 0.42]] as const) o.torre(x, 0.44, z, 0.5, 1, 2, '#6b6558');
  return o;
}

function cruzador(): Obra {
  const o = new Obra();
  const c = o.casco({ L: 4.75, W: 0.78, H: 0.32, cor: '#8a3f2a', conves: '#7a6a54' });
  o.torre(1.42, c(1.42), 0, 1.12, 1, 3, '#a4553a');
  o.caixa(0.88, c(0.88), 0, 0.4, 0.13, 0.44, '#857d6e');
  o.torre(0.88, c(0.88) + 0.13, 0, 1.12, 1, 3, '#a4553a');
  o.torre(-1.62, c(-1.62), 0, 1.12, -1, 3, '#a4553a');
  o.caixa(-0.2, c(0), 0, 1.75, 0.17, 0.56, '#968d7c');
  o.caixa(0.3, c(0) + 0.17, 0, 0.62, 0.24, 0.46, '#b3a996', 0.05);
  o.caixa(0.36, c(0) + 0.41, 0, 0.42, 0.2, 0.38, '#968d7c', 0.08);
  o.janelas(0.36, c(0) + 0.5, 0.4, 0.36);
  o.janelas(0.3, c(0) + 0.3, 0.61, 0.455);
  o.caixa(0.36, c(0) + 0.61, 0, 0.24, 0.08, 0.5, '#6b6558');
  o.mastro(0.2, c(0) + 0.6, 0.62);
  o.chamine(-0.22, c(0) + 0.17, 0.46, 0.125, '#7b7364', '#c4622a');
  o.chamine(-0.72, c(0) + 0.17, 0.4, 0.115, '#7b7364', '#c4622a');
  o.mastro(-1.02, c(0) + 0.17, 0.5);
  for (const z of [-0.3, 0.3]) {
    o.bote(-0.3, c(0) + 0.22, z);
    o.bote(-0.62, c(0) + 0.22, z);
    o.torre(-0.98, c(0) + 0.05, z * 0.8, 0.45, -1, 2, '#6b6558');
  }
  return o;
}

function destroyer(): Obra {
  const o = new Obra();
  const c = o.casco({ L: 3.75, W: 0.66, H: 0.28, cor: '#4d6a6e', conves: '#6a6a60' });
  o.torre(1.1, c(1.1), 0, 1, 1, 2, '#64868a');
  o.caixa(0.48, c(0.4), 0, 0.56, 0.2, 0.46, '#9a9484', 0.04);
  o.caixa(0.5, c(0.4) + 0.2, 0, 0.38, 0.19, 0.38, '#b3a996', 0.08);
  o.janelas(0.5, c(0.4) + 0.28, 0.36, 0.36);
  o.mastro(0.34, c(0.4) + 0.38, 0.66);
  o.chamine(-0.05, c(0), 0.42, 0.11, '#5d7678', '#d9cfba');
  o.chamine(-0.48, c(0), 0.36, 0.1, '#5d7678', '#d9cfba');
  // Tubos de torpedo e cargas de profundidade
  for (const dz of [-0.09, -0.03, 0.03, 0.09]) o.vara([-1, c(-1) + 0.09, dz], [-0.68, c(-1) + 0.11, dz], 0.026, '#2f3b3c');
  o.torre(-1.25, c(-1.2), 0, 0.9, -1, 2, '#64868a');
  for (const z of [-0.17, 0, 0.17]) o.cil(-1.68, c(-1.7), z, 0.055, 0.11, '#b8622f');
  for (const z of [-0.26, 0.26]) o.bote(0.02, c(0) + 0.1, z);
  return o;
}

function fragata(): Obra {
  const o = new Obra();
  const c = o.casco({ L: 2.78, W: 0.64, H: 0.27, cor: '#66694a', conves: '#777460' });
  // Lançador de foguetes na proa
  o.cil(0.74, c(0.74), 0, 0.14, 0.05, '#2c2926');
  const caixote = o.caixa(0.78, c(0.74) + 0.05, 0, 0.32, 0.17, 0.26, '#7e8159');
  caixote.rotation.z = 0.42;
  for (const dz of [-0.075, 0.015, 0.095]) o.vara([0.8, c(0.74) + 0.18, dz], [1.0, c(0.74) + 0.275, dz], 0.03, '#c4622a');
  o.caixa(0.16, c(0.1), 0, 0.62, 0.21, 0.46, '#a39a87', 0.04);
  o.caixa(0.22, c(0.1) + 0.21, 0, 0.36, 0.18, 0.38, '#b8ae9a', 0.1);
  o.janelas(0.22, c(0.1) + 0.28, 0.34, 0.355);
  o.mastro(0.08, c(0.1) + 0.39, 0.58);
  o.chamine(-0.3, c(0), 0.34, 0.1, '#5f6246', '#d9cfba');
  // Heliponto com míssil deitado
  o.caixa(-0.88, c(-0.8), 0, 0.72, 0.035, 0.5, '#4f4d42');
  o.caixa(-0.88, c(-0.8) + 0.036, 0, 0.05, 0.006, 0.26, '#e2d8c2');
  o.caixa(-0.8, c(-0.8) + 0.036, 0, 0.18, 0.006, 0.05, '#e2d8c2');
  o.vara([-1.14, c(-0.8) + 0.1, 0.16], [-0.62, c(-0.8) + 0.1, 0.16], 0.036, '#d9cfba');
  const ogiva = o.por(new T.ConeGeometry(0.036, 0.12, 8), '#c4622a', -0.56, c(-0.8) + 0.1, 0.16);
  ogiva.rotation.z = -Math.PI / 2;
  return o;
}

function submarino(): Obra {
  const o = new Obra();
  const pele = { neve: 0.12, ferrugem: 0.4 };
  const corpo = o.por(new T.CapsuleGeometry(0.27, 2.15, 10, 22), '#39454a', 0, 0.02, 0, pele);
  corpo.rotation.z = Math.PI / 2;
  corpo.scale.set(0.85, 1, 1);
  const dorso = o.caixa(-0.05, 0.2, 0, 1.9, 0.07, 0.2, '#2b3438', 0.05);
  dorso.receiveShadow = true;
  const vela = new T.CylinderGeometry(0.2, 0.23, 0.4, 20);
  const m = o.por(vela, '#46555a', 0.22, 0.44, 0, pele);
  m.scale.z = 0.5;
  o.cil(0.22, 0.63, 0, 0.17, 0.02, '#1b2022').scale.z = 0.48;
  o.caixa(0.26, 0.46, 0, 0.13, 0.018, 0.6, '#39454a');
  o.vara([0.2, 0.6, 0], [0.2, 1.02, 0], 0.017, '#1f2426');
  o.vara([0.2, 1.01, 0], [0.27, 1.01, 0], 0.02, '#1f2426');
  o.vara([0.1, 0.6, 0], [0.1, 0.86, 0], 0.011, '#1f2426');
  o.caixa(-1.18, 0.12, 0, 0.2, 0.32, 0.035, '#39454a', 0.2);
  o.caixa(-1.16, 0.08, 0, 0.18, 0.025, 0.52, '#39454a');
  for (const x of [-0.6, 0.75]) o.cil(x, 0.27, 0, 0.065, 0.02, '#c4622a');
  for (const x of [0.36, 0.43]) o.caixa(x, 0.5, 0.108, 0.03, 0.09, 0.012, '#d9cfba');
  return o;
}

function corveta(): Obra {
  const o = new Obra();
  const c = o.casco({ L: 1.8, W: 0.58, H: 0.25, cor: '#b0a48e', conves: '#7a6a54', fundo: '#8a3f2a' });
  o.torre(0.42, c(0.42), 0, 0.72, 1, 1, '#c4622a');
  o.caixa(-0.08, c(0), 0, 0.5, 0.19, 0.4, '#94482f', 0.04);
  o.caixa(-0.04, c(0) + 0.19, 0, 0.32, 0.18, 0.32, '#cfc6b4', 0.1);
  o.janelas(-0.04, c(0) + 0.27, 0.3, 0.3);
  o.mastro(-0.16, c(0) + 0.36, 0.5);
  // Antena parabólica do satélite
  o.vara([-0.58, c(-0.5), 0], [-0.58, c(-0.5) + 0.2, 0], 0.024, '#2c2926');
  const prato = o.por(new T.SphereGeometry(0.2, 16, 8, 0, Math.PI * 2, 0, 1.05), '#d9cfba', -0.52, c(-0.5) + 0.12, 0);
  prato.rotation.set(0, 0, 2.35);
  return o;
}

function boia(): Obra {
  const o = new Obra();
  o.cil(0, -0.06, 0, 0.3, 0.2, '#b8551f', 0.27, 18);
  o.cil(0, 0.12, 0, 0.275, 0.035, '#d9cfba', 0.27, 18);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.4;
    o.vara([Math.cos(a) * 0.19, 0.14, Math.sin(a) * 0.19], [Math.cos(a) * 0.06, 0.64, Math.sin(a) * 0.06], 0.02, '#c4622a');
  }
  o.cil(0, 0.36, 0, 0.115, 0.03, '#d9cfba');
  o.cil(0, 0.62, 0, 0.09, 0.03, '#2c2926');
  o.por(new T.SphereGeometry(0.075, 12, 8), new T.MeshBasicMaterial({ color: '#ffb45e' }), 0, 0.71, 0);
  return o;
}

export const MODELOS: Record<string, { criar: () => Obra; L: number; W: number }> = {
  porta_avioes: { criar: portaAvioes, L: 6, W: 2 },
  cruzador: { criar: cruzador, L: 5, W: 1 },
  destroyer: { criar: destroyer, L: 4, W: 1 },
  fragata: { criar: fragata, L: 3, W: 1 },
  submarino: { criar: submarino, L: 3, W: 1 },
  corveta: { criar: corveta, L: 2, W: 1 },
  boia: { criar: boia, L: 1, W: 1 },
};
export { Obra };
