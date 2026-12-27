// O mar que se mexe: a pintura da baía desenhada em WebGL atrás da página, com a água e o gelo ondulando e a
// terra parada. Segue os elementos `.baia` da tela, então acompanha sozinha a câmera dos tabuleiros. Sem WebGL,
// num computador lento ou com as animações desligadas, vale a imagem fixa do CSS.

import { suavizar, type Enquadre } from './transicao';
import { animado } from './vista';

type Quadro = { x: number; y: number; w: number; rival: boolean };

const VERTICE = `#version 300 es
in vec2 p; void main(){ gl_Position=vec4(p,0.,1.); }`;

const FRAGMENTO = `#version 300 es
precision highp float;
uniform sampler2D pintura, mascara;
uniform vec2 tela;
uniform float t, fusao; // fusao < 0: as duas baías lado a lado; de 0 a 1: uma vira a outra
uniform vec4 a, b;      // canto, largura e se é a do rival
out vec4 cor;
float acaso(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
float ruido(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(acaso(i),acaso(i+vec2(1,0)),f.x),mix(acaso(i+vec2(0,1)),acaso(i+vec2(1,1)),f.x),f.y); }
vec3 baia(vec2 p, vec4 r){
  vec2 uv=(p-r.xy)/vec2(r.z,r.z/1.5);
  vec2 q=uv*vec2(60.,40.); // em casas
  // Ondas largas, bem maiores que as placas de gelo: cada placa sobe e desce inteira.
  vec2 onda=vec2(
    sin(q.x*.42+q.y*.8+t*.55)*.6+sin(q.x*.9-q.y*.6+t*.83)*.4,
    sin(q.x*.55-q.y*.35+t*.72)*.7+sin(q.x*.23+q.y*1.05-t*.6)*.5)*vec2(.085,.062);
  // Ondas miúdas, só na água.
  vec2 miuda=vec2(sin(q.y*5.2+q.x*.7+t*1.25)+.6*sin(q.y*8.7-q.x*1.1-t*1.7),.35*sin(q.x*2.1+q.y*3.+t*1.1))*.035;
  vec4 m=texture(mascara,uv);
  vec2 d=(onda*m.r+miuda*m.g)/vec2(60.,40.);
  d*=texture(mascara,uv+d).r; // perto do cais a água não puxa a pedra
  vec3 c=texture(pintura,uv+d).rgb;
  float brilho=ruido(vec2(q.x*.55+t*.22,q.y*2.6-t*.1))*.6+ruido(vec2(q.x*1.3-t*.3,q.y*5.5+t*.16))*.4;
  c*=1.+m.g*(brilho-.5)*.42;
  return r.w>.5 ? c*vec3(.84,.97,1.07) : c; // as águas do rival são mais frias
}
void main(){
  vec2 p=vec2(gl_FragCoord.x,tela.y-gl_FragCoord.y);
  vec3 c=baia(p,a);
  if(fusao>=0.) { if(fusao>0.) c=mix(c,baia(p,b),fusao); }
  else {
    // A costa das duas baías se encontra no meio do caminho entre uma e outra.
    float meio=(a.x+b.x+(a.z+b.z)*.5)*.5, faixa=tela.x*.07;
    float k=(p.x-meio)*sign(b.x-a.x)/faixa+(ruido(p/vec2(60.,22.))-.5)*1.1;
    k=smoothstep(-1.,1.,k);
    if(k>=1.) c=baia(p,b); else if(k>0.) c=mix(c,baia(p,b),k);
  }
  cor=vec4(c,1.);
}`;

/** A baía cobrindo a janela, como no fundo das outras telas. */
function capa(): Quadro {
  const w = Math.max(innerWidth, innerHeight * 1.5);
  return { x: (innerWidth - w) / 2, y: (innerHeight - w / 1.5) * 0.12, w, rival: false };
}

/** O mesmo, na medida que os tabuleiros usam para se aproximar. */
export function enquadreDaCapa(): Enquadre {
  const { x, y, w } = capa();
  return { x: x + w / 2, y: y + w / 3, casa: w / 60 };
}

function baiasNaTela(): Quadro[] {
  const lista: Quadro[] = [];
  for (const baia of document.querySelectorAll<HTMLElement>('.regiao:not(.plana) .baia')) {
    if (baia.closest('.saindo')) continue;
    const r = baia.getBoundingClientRect();
    if (r.width) lista.push({ x: r.left, y: r.top, w: r.width, rival: !!baia.closest('.rival') });
  }
  return lista.slice(0, 2);
}

const VOLTA = 1_300;
const LENTO = 45; // ms por quadro
const PERIODO = 30; // ms entre quadros quando só a água se mexe

async function carregar(nome: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = `${import.meta.env.BASE_URL}arte/${nome}.webp`;
  await img.decode();
  return img;
}

function montar(gl: WebGL2RenderingContext, imagens: HTMLImageElement[]) {
  const programa = gl.createProgram();
  for (const [tipo, texto] of [[gl.VERTEX_SHADER, VERTICE], [gl.FRAGMENT_SHADER, FRAGMENTO]] as const) {
    const parte = gl.createShader(tipo)!;
    gl.shaderSource(parte, texto);
    gl.compileShader(parte);
    gl.attachShader(programa, parte);
  }
  gl.linkProgram(programa);
  if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) return null;
  gl.useProgram(programa);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(programa, 'p');
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  for (const [n, img] of imagens.entries()) {
    gl.activeTexture(gl.TEXTURE0 + n);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  const lugar = (nome: string) => gl.getUniformLocation(programa, nome);
  gl.uniform1i(lugar('mascara'), 1);
  const [tela, t, fusao, a, b] = ['tela', 't', 'fusao', 'a', 'b'].map(lugar) as [WebGLUniformLocation, ...WebGLUniformLocation[]];
  const vetor = (onde: WebGLUniformLocation, { x, y, w, rival }: Quadro) => gl.uniform4f(onde, x, y, w, rival ? 1 : 0);
  return (segundos: number, uma: Quadro, outra: Quadro, mistura: number, escala: number) => {
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform2f(tela, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform1f(t!, segundos);
    gl.uniform1f(fusao!, mistura);
    const medir = (q: Quadro): Quadro => ({ ...q, x: q.x * escala, y: q.y * escala, w: q.w * escala });
    vetor(a!, medir(uma));
    vetor(b!, medir(outra));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

export async function ligarMar(fundo: HTMLElement): Promise<void> {
  // Nada é baixado nem calculado enquanto as animações estão desligadas.
  while (!animado()) await new Promise((ligar) => setTimeout(ligar, 500));
  const { dataset } = document.documentElement;
  // Sem folga para o mar, também não há para o balanço dos navios, que redesenha a tela sem parar.
  dataset.lento = 'sim';
  const tela = document.createElement('canvas');
  // Sem placa de vídeo, a conta cairia no processador: melhor a imagem fixa.
  const gl = tela.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true });
  if (!gl) return;
  let pintar: ReturnType<typeof montar>;
  try {
    pintar = montar(gl, await Promise.all([carregar('baia'), carregar('mar')]));
  } catch {
    return;
  }
  if (!pintar) return;
  fundo.append(tela);
  delete dataset.lento;
  let ativo = true;
  const desistir = () => {
    ativo = false;
    dataset.lento = 'sim';
    delete dataset.mar;
    tela.remove();
  };
  tela.addEventListener('webglcontextlost', desistir);

  let antes = '';
  let pintadoEm = 0;
  let quadroEm = 0;
  let demoras: number[] = [];
  /** O último lugar da baía num tabuleiro, de onde a câmera se afasta quando ele sai. */
  let doTabuleiro: Quadro | null = null;
  let afastando: { de: Quadro; desde: number } | null = null;

  const passo = (agora: number) => {
    if (!ativo) return;
    if (dataset.animado === 'nao') {
      delete dataset.mar;
      antes = '';
      demoras = [];
      setTimeout(() => requestAnimationFrame(passo), 500);
      return;
    }
    requestAnimationFrame(passo);
    demoras.push(agora - quadroEm);
    quadroEm = agora;
    if (demoras.length === 90) {
      if (demoras.sort((x, y) => x - y)[45]! > LENTO) return desistir();
      demoras = [];
    }

    const baias = baiasNaTela();
    if (baias.length) {
      doTabuleiro = baias.at(-1)!;
      afastando = null;
    } else if (doTabuleiro) {
      afastando = { de: doTabuleiro, desde: agora };
      doTabuleiro = null;
    }
    let [uma, outra = uma] = baias.length ? baias : [capa()];
    let mistura = baias.length === 2 ? -1 : 0;
    if (afastando) {
      const k = suavizar(Math.min(1, (agora - afastando.desde) / VOLTA));
      const { de } = afastando;
      const ate = uma!;
      const entre = (x: 'x' | 'y' | 'w') => de[x] + (ate[x] - de[x]) * k;
      outra = { x: entre('x'), y: entre('y'), w: entre('w'), rival: false };
      uma = { ...outra, rival: de.rival };
      mistura = k;
      if (k >= 1) afastando = null;
    }

    const escala = Math.min(devicePixelRatio || 1, 1.25);
    const [w, h] = [Math.round(innerWidth * escala), Math.round(innerHeight * escala)];
    const agoraEm = JSON.stringify([uma, outra, mistura, w, h]);
    if (agoraEm === antes && agora - pintadoEm < PERIODO) return;
    antes = agoraEm;
    pintadoEm = agora;
    if (tela.width !== w || tela.height !== h) [tela.width, tela.height] = [w, h];
    pintar(agora / 1000, uma!, outra!, mistura, escala);
    dataset.mar = 'vivo';
  };
  requestAnimationFrame(passo);
}
