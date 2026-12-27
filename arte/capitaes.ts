// Retratos expressionistas: um rosto esculpido por campo de distância, com as feições torcidas,
// e depois repintado com pinceladas que seguem a forma (camadas de pincel grosso a fino).
import * as T from 'three';
import { exportar, fotografar } from './estudio';

type Rosto = {
  pele: string; casaco: string; pelo: string; chapeu: 0 | 1 | 2 | 3 | 4; // 0 nada, 1 quepe, 2 gorro, 3 pele, 4 capuz
  corChapeu: string; barba: number; bigode: number; cabelo: number; // comprimento, de 0 a 1
  queixo: number; largura: number; nariz: number; boca: number; giro: number; inclina: number;
  borrao: [x: number, y: number, raio: number, angulo: number]; puxa: number; tapaOlho?: boolean; fundo: string; brilho: string; idade: number;
};

export const CAPITAES: Rosto[] = [
  { pele: '#b98a6c', casaco: '#2b3a3c', pelo: '#a9a293', chapeu: 1, corChapeu: '#22292b', barba: 0.95, bigode: 1, cabelo: 0.2, queixo: 1.05, largura: 1.04, nariz: 1.15, boca: -0.3, giro: 0.42, inclina: 0.05, borrao: [0.3, 0.05, 0.62, 0.75], puxa: 0.16, fundo: '#4a4239', brilho: '#e8772e', idade: 1 },
  { pele: '#c39a7e', casaco: '#6b3a22', pelo: '#3a2a20', chapeu: 2, corChapeu: '#2f6863', barba: 0, bigode: 0, cabelo: 0.8, queixo: 0.82, largura: 0.93, nariz: 0.9, boca: 0.1, giro: -0.38, inclina: -0.09, borrao: [-0.28, -0.3, 0.6, -0.8], puxa: 0.14, fundo: '#39413f', brilho: '#3fafa6', idade: 0.45 },
  { pele: '#7a5038', casaco: '#3a3d36', pelo: '#1c1714', chapeu: 1, corChapeu: '#51301e', barba: 0.35, bigode: 0.6, cabelo: 0.1, queixo: 1.12, largura: 1.06, nariz: 1.05, boca: 0.2, giro: 0.3, inclina: 0.1, borrao: [-0.3, 0.1, 0.55, 0.85], puxa: 0.13, fundo: '#54483a', brilho: '#e8772e', idade: 0.6 },
  { pele: '#c7a287', casaco: '#3d3129', pelo: '#c8c0b0', chapeu: 3, corChapeu: '#5d4c3b', barba: 0, bigode: 0, cabelo: 0.7, queixo: 0.88, largura: 0.98, nariz: 1.2, boca: -0.35, giro: -0.46, inclina: 0.06, borrao: [0.25, -0.2, 0.62, 0.9], puxa: 0.17, fundo: '#2f3a3b', brilho: '#e8772e', idade: 1.1 },
  { pele: '#a9785a', casaco: '#a3502a', pelo: '#5b2f1c', chapeu: 0, corChapeu: '#000000', barba: 0.7, bigode: 0.9, cabelo: 0.35, queixo: 1.1, largura: 1.08, nariz: 1.0, boca: -0.1, giro: 0.36, inclina: -0.07, borrao: [0.1, 0.28, 0.5, -0.95], puxa: 0.15, tapaOlho: true, fundo: '#3b3a35', brilho: '#3fafa6', idade: 0.8 },
  { pele: '#5f3d2b', casaco: '#24494a', pelo: '#15110f', chapeu: 4, corChapeu: '#7a6a4e', barba: 0, bigode: 0, cabelo: 0.4, queixo: 0.86, largura: 0.94, nariz: 0.95, boca: 0, giro: -0.3, inclina: 0.1, borrao: [-0.2, -0.05, 0.55, 0.8], puxa: 0.13, fundo: '#54453a', brilho: '#3fafa6', idade: 0.5 },
  { pele: '#b58d74', casaco: '#33373a', pelo: '#77705f', chapeu: 0, corChapeu: '#000000', barba: 0, bigode: 1.1, cabelo: 0, queixo: 1.0, largura: 1.0, nariz: 1.3, boca: -0.4, giro: 0.5, inclina: 0.03, borrao: [0.05, -0.35, 0.65, -0.7], puxa: 0.18, fundo: '#463a30', brilho: '#e8772e', idade: 1.2 },
  { pele: '#b48f63', casaco: '#574a3a', pelo: '#211c1a', chapeu: 2, corChapeu: '#a3502a', barba: 0.15, bigode: 0.25, cabelo: 0.6, queixo: 0.95, largura: 1.03, nariz: 0.88, boca: 0.15, giro: -0.42, inclina: -0.05, borrao: [0.25, 0.12, 0.55, 0.85], puxa: 0.14, fundo: '#33403f', brilho: '#e8772e', idade: 0.35 },
];

const FRAG = /* glsl */ `
precision highp float;
uniform vec2 tela; uniform float semente;
uniform vec3 pele, casaco, pelo, corChapeu, fundo, brilho;
uniform float barba, bigode, cabelo, queixo, largura, nariz, boca, giro, inclina, tapa, idade; uniform int chapeu; uniform vec4 borrao;
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return n3(p)*.5+n3(p*2.1)*.3+n3(p*4.3)*.2;}
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
float elip(vec3 p,vec3 r){float a=length(p/r),b=length(p/(r*r));return a*(a-1.)/b;}
float caps(vec3 p,vec3 a,vec3 b,float ra,float rb){vec3 q=p-a,d=b-a;float h=clamp(dot(q,d)/dot(d,d),0.,1.);return length(q-d*h)-mix(ra,rb,h);}
mat2 gir(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
vec2 junta(vec2 a,vec2 b){return a.x<b.x?a:b;}
// materiais: 1 pele 2 olho 3 pelo 4 chapeu 5 casaco 6 lábio 7 metal 8 tapa-olho
vec2 cabeca(vec3 p){
  float lado=sign(p.x); vec3 s=vec3(abs(p.x),p.yz);
  float d=elip(p-vec3(0.,.28,-.14),vec3(.8*largura,.96,.94));
  d=smin(d,elip(p-vec3(0.,-.56,.12),vec3(.5*queixo*largura,.56,.58)),.34);
  d=smin(d,length(p-vec3(0.,-.94,.5))-.15*queixo,.2);
  d=smin(d,length(s-vec3(.43*largura,-.12,.5))-.2,.16);
  d=smax(d,-(length(s-vec3(.56*largura,-.52,.62))-.15*idade),.26);
  d=smin(d,caps(s,vec3(.08,.27,.8),vec3(.5,.24+.05*lado*idade,.56),.1,.07),.1);
  d=smax(d,-(length(s-vec3(.31,.07,.9))-.17),.13);
  d=smin(d,caps(p,vec3(0.,.2,.8),vec3(.03,-.2,.86+.2*nariz),.065,.115*nariz),.07);
  d=smin(d,length(s-vec3(.105*nariz,-.24,.86))-.075,.06);
  d=smin(d,elip(s-vec3(.83*largura,.0,-.12),vec3(.09,.24,.17)),.06);
  d=smax(d,-(caps(s,vec3(.16,-.24,.98),vec3(.34,-.56,.76),.012,.03)),.09*idade+.02);
  float cy=boca*.12*s.x*3.;
  d=smin(d,caps(s,vec3(0.,-.46+cy*0.,.83),vec3(.2,-.49+cy,.73),.055,.03),.05);
  d=smin(d,caps(s,vec3(0.,-.585,.82),vec3(.17,-.565+cy,.73),.06,.03),.05);
  d=smax(d,-caps(s,vec3(0.,-.525,.9),vec3(.24,-.52+cy*1.2,.76),.016,.01),.03);
  d+=(fbm(p*vec3(5.,11.,5.)+semente)-.5)*.05*idade;
  float m=1.;
  if(abs(p.y+.52-cy)<.085&&s.x<.21&&p.z>.7) m=6.;
  vec2 r=vec2(d,m);
  r=junta(r,vec2(length(s-vec3(.3,.065,.655))-.155,2.));
  // pálpebra pesada
  float palp=max(length(s-vec3(.3,.07,.655))-.178,-(p.y-.095+.02*idade*s.x));
  r=junta(r,vec2(palp,1.));
  r=junta(r,vec2(max(length(s-vec3(.3,.06,.655))-.172,p.y+.035),1.));
  float fio=(fbm(p*vec3(13.,4.,13.)+semente)-.5)*.17;
  // sobrancelhas
  r=junta(r,vec2(caps(s,vec3(.13,.24,.9),vec3(.5,.31,.65),.045,.03)+fio*.4,3.));
  if(barba>0.){
    float c=barba*.42;
    float b=elip(p-vec3(0.,-.72-c*.5,.16),vec3(.6*queixo*largura+c*.12,.42+c,.56+c*.25));
    b=smin(b,elip(s-vec3(.66*largura,-.25,.02),vec3(.16,.42,.3)),.2);
    b=smax(b,-(elip(p-vec3(0.,-.5,1.),vec3(.3,.15,.5))),.08);
    b=smax(b,p.y+.12+.45*smoothstep(.62,.2,s.x),.12);
    r=junta(r,vec2(b+fio*(.5+barba),3.));
  }
  if(bigode>0.) r=junta(r,vec2(caps(s,vec3(.04,-.37,.93),vec3(.3+.08*bigode,-.47-.1*bigode,.7),.075*bigode,.03)+fio*.45,3.));
  if(cabelo>0.){
    float k=elip(p-vec3(0.,.36,-.24),vec3(.88*largura,.98,.95));
    k=smin(k,elip(s-vec3(.78*largura,-.05-cabelo*.55,-.22),vec3(.17,.35+cabelo*.55,.34)),.16);
    k=smax(k,-(elip(p-vec3(.05,-.12,.95),vec3(.72*largura,.88,.86))),.08);
    r=junta(r,vec2(k+fio*.9,3.));
  }
  if(tapa>.5){
    r=junta(r,vec2(elip(p-vec3(.31,.06,.84),vec3(.23,.2,.09)),8.));
    vec3 q=p; q.xy=gir(-.42)*q.xy; r=junta(r,vec2(max(abs(q.y-.02)-.028,abs(d)-.03),8.));
  }
  if(chapeu==1){
    vec3 q=p-vec3(0.,.78,-.08); q.yz=gir(.16)*q.yz;
    float base=max(length(q.xz/vec2(.9*largura,1.))-1.,abs(q.y)-.17)*.85;
    float copa=elip(q-vec3(.02,.38,.02),vec3(1.2*largura,.27,1.2))+(fbm(q*3.+semente)-.5)*.09;
    r=junta(r,vec2(smin(base,copa,.1),4.));
    vec3 a=q-vec3(0.,-.19,.72); a.yz=gir(-.4)*a.yz;
    r=junta(r,vec2(max(elip(a,vec3(.72,.055,.52)),-q.z+.3),8.));
    r=junta(r,vec2(elip(q-vec3(0.,.12,1.02),vec3(.15,.15,.07))+(n3(q*22.)-.5)*.03,7.));
    r=junta(r,vec2(max(abs(q.y+.13)-.03,abs(length(q.xz/vec2(.92*largura,1.02))-1.)-.03),7.));
  } else if(chapeu==2){
    vec3 q=p-vec3(0.,.5,-.14);
    float g=elip(q,vec3(.93*largura,1.0,1.03)); g=smax(g,-(q.y-.12),.05);
    float dob=max(abs(q.y-.2)-.17,length(q.xz/vec2(1.*largura,1.1))-1.)*.8;
    r=junta(r,vec2(smin(g,dob-.03,.05)+sin(atan(q.x,q.z)*46.)*.012,4.));
  } else if(chapeu==3){
    vec3 q=p-vec3(0.,.62,-.12);
    float f=max(length(q.xz/vec2(1.02*largura,1.12))-1.,abs(q.y-.12)-.24)*.8-.07;
    f=smin(f,elip(q-vec3(0.,.42,0.),vec3(.8,.4,.85)),.12);
    f=smin(f,elip(s-vec3(.93*largura,-.12,-.1),vec3(.2,.56,.33)),.12);
    r=junta(r,vec2(f+(fbm(p*vec3(15.,9.,15.))-.5)*.24,4.));
  } else if(chapeu==4){
    float o=elip(p-vec3(0.,.16,-.3),vec3(1.16*largura,1.42,1.2));
    o=smax(o,-elip(p-vec3(0.,.02,.72),vec3(.82*largura,1.1,1.15)),.12);
    r=junta(r,vec2(o+(fbm(p*vec3(3.,1.6,3.)+semente)-.5)*.16,4.));
  }
  return r;
}
vec2 mapa(vec3 p){
  vec3 q=p; q.xz=gir(giro)*q.xz; q.xy=gir(inclina)*q.xy;
  vec2 r=cabeca(q);
  float dobra=(fbm(p*vec3(3.2,1.3,3.)+semente)-.5)*.2;
  r=junta(r,vec2(caps(p,vec3(0.,-.8,-.18),vec3(0.,-1.7,-.25),.4,.46),1.));
  float t=elip(p-vec3(0.,-2.35,-.3),vec3(1.95,1.05,.95));
  vec3 s=vec3(abs(p.x),p.yz);
  float gola=caps(s,vec3(.72,-1.0,-.25),vec3(.2,-1.95,.58),.2,.26);
  r=junta(r,vec2(smin(t,gola,.1)+dobra,5.));
  r=junta(r,vec2(length(p-vec3(.42,-2.05,.72))-.08,7.));
  return r;
}
vec3 normal(vec3 p){vec2 e=vec2(.004,0.);return normalize(vec3(mapa(p+e.xyy).x-mapa(p-e.xyy).x,mapa(p+e.yxy).x-mapa(p-e.yxy).x,mapa(p+e.yyx).x-mapa(p-e.yyx).x));}
float sombra(vec3 o,vec3 l){float t=.06,r=1.;for(int i=0;i<26;i++){float d=mapa(o+l*t).x;r=min(r,9.*d/t);t+=clamp(d,.03,.25);if(r<.02||t>4.)break;}return clamp(r,0.,1.);}
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*tela)/tela.y*3.5; uv.y-=.42;
  // As feições torcem em volta de um ponto, como tinta fresca arrastada.
  vec2 b=uv-borrao.xy; float f=exp(-dot(b,b)/(borrao.z*borrao.z)); uv=borrao.xy+gir(borrao.w*f)*b;
  uv.x+=.07*sin(uv.y*3.1+semente)*f+.05*(n3(vec3(uv*2.2,semente))-.5);
  vec3 o=vec3(0.,.02,6.),d=normalize(vec3(uv*.985,-6.)); 
  float t=4.; vec2 h=vec2(1.); bool bateu=false;
  for(int i=0;i<130;i++){h=mapa(o+d*t);if(h.x<.002){bateu=true;break;}t+=h.x*.62;if(t>9.)break;}
  float man=fbm(vec3(uv*1.1,semente*3.)), man2=fbm(vec3(uv*vec2(.8,2.1)+4.,semente));
  float ladoLuz=giro>0.?1.:-1.;
  vec3 cor=fundo*(.45+1.15*man);
  cor=mix(cor,brilho*.62,smoothstep(.52,.72,man2)*.6*smoothstep(-.4,1.6,uv.x*ladoLuz));
  cor=mix(cor,vec3(.62,.59,.53),smoothstep(.62,.74,fbm(vec3(uv*2.3+9.,semente)))*.32);
  if(bateu){
    vec3 p=o+d*t,n=normal(p); vec3 q=p; q.xz=gir(giro)*q.xz; q.xy=gir(inclina)*q.xy;
    float m=h.y,man3=fbm(p*3.4+semente),fino=fbm(p*vec3(12.,5.,12.));
    vec3 base=pele; float br=.12;
    if(m<1.5){
      base=mix(pele*vec3(.8,.86,.84),pele*vec3(1.22,.92,.8),man3);
      float corado=exp(-7.*dot(q-vec3(0.,-.2,1.),q-vec3(0.,-.2,1.)))+.8*exp(-9.*pow(length(vec2(abs(q.x)-.45,q.y+.18)),2.));
      base=mix(base,vec3(.62,.2,.11),clamp(corado,0.,1.)*.5);
      base=mix(base,vec3(.2,.27,.27),smoothstep(.2,.06,length(vec2(abs(q.x)-.3,(q.y-.03)*1.1)))*.55*step(.4,q.z));
      base=mix(base,pelo*.6,smoothstep(-.35,-.65,q.y)*.28*step(.01,barba+bigode)); br=.3;
    } else if(m<2.5){
      vec2 e=vec2(abs(q.x)-.3+.03*sign(q.x)*ladoLuz,q.y-.05); float r=length(e);
      base=mix(vec3(.74,.68,.58),vec3(.1,.07,.05),smoothstep(.085,.07,r)); base=mix(base,brilho*.55,smoothstep(.07,.06,r)*smoothstep(.03,.045,r)); br=1.2;
    } else if(m<3.5) base=mix(pelo*.45,pelo*1.35,fino);
    else if(m<4.5) base=corChapeu*(.5+1.1*man3);
    else if(m<5.5){base=casaco*(.45+1.15*man3); base=mix(base,vec3(.7,.67,.61),smoothstep(.6,.72,fbm(p*2.6+31.))*smoothstep(.35,.8,n.y)*.8);}
    else if(m<6.5) base=pele*vec3(.72,.4,.36);
    else if(m<7.5){base=vec3(.72,.5,.2)*(.5+fino); br=1.3;}
    else {base=vec3(.05,.045,.04); br=.5;}
    vec3 l1=normalize(vec3(-.75*ladoLuz,.75,.75)),l2=normalize(vec3(.95*ladoLuz,.15,-.05));
    float s1=sombra(p+n*.02,l1),d1=max(dot(n,l1),0.);
    float ao=clamp(mapa(p+n*.16).x/.16,0.,1.)*.6+.4;
    vec3 luz=vec3(1.45,1.22,.94)*d1*s1*1.55+vec3(.3,.36,.38)*(.55+.45*n.y)*ao;
    cor=base*luz+brilho*pow(max(dot(n,l2),0.),1.4)*.5*ao;
    cor+=br*pow(max(dot(reflect(d,n),l1),0.),22.)*s1*vec3(.9,.8,.62);
  }
  cor=cor/(1.+cor*.35);
  gl_FragColor=vec4(pow(clamp(cor,0.,1.),vec3(1./2.05)),1.);
}`;

/** Repinta a imagem com pinceladas longas que seguem a forma. O traço leva a cor de onde começou, e por isso borra. */
function pincelar(fonte: ImageData, puxa: number, semente: number): ImageData {
  const { width: w, height: h, data: e } = fonte;
  let s = semente * 7919 + 13;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const tela = document.createElement('canvas');
  tela.width = w;
  tela.height = h;
  const c = tela.getContext('2d', { willReadFrequently: true })!;
  c.fillStyle = '#3a322a';
  c.fillRect(0, 0, w, h);
  c.lineCap = 'round';
  for (const [largura, limite, alongar] of [[44, 0, 5], [24, 14, 5], [13, 17, 5], [7, 20, 5], [4, 30, 4]] as const) {
    // Versão borrada no tamanho do pincel, para o pincel grosso não caçar detalhe.
    const b = document.createElement('canvas');
    b.width = w;
    b.height = h;
    const bc = b.getContext('2d', { willReadFrequently: true })!;
    const orig = document.createElement('canvas');
    orig.width = w;
    orig.height = h;
    orig.getContext('2d')!.putImageData(fonte, 0, 0);
    bc.filter = `blur(${largura * 0.28}px)`;
    bc.drawImage(orig, 0, 0);
    const m = bc.getImageData(0, 0, w, h).data;
    const agora = c.getImageData(0, 0, w, h).data;
    const luz = (x: number, y: number) => {
      const p = (Math.max(0, Math.min(h - 1, y | 0)) * w + Math.max(0, Math.min(w - 1, x | 0))) * 4;
      return m[p]! * 0.3 + m[p + 1]! * 0.59 + m[p + 2]! * 0.11;
    };
    const pontos: [number, number][] = [];
    const passo = largura * 0.55;
    for (let y = 0; y < h; y += passo) for (let x = 0; x < w; x += passo) pontos.push([x + (r() - 0.5) * passo, y + (r() - 0.5) * passo]);
    for (let i = pontos.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pontos[i], pontos[j]] = [pontos[j]!, pontos[i]!]; }
    for (const [x0, y0] of pontos) {
      const p = (Math.max(0, Math.min(h - 1, y0 | 0)) * w + Math.max(0, Math.min(w - 1, x0 | 0))) * 4;
      const erro = Math.abs(m[p]! - agora[p]!) + Math.abs(m[p + 1]! - agora[p + 1]!) + Math.abs(m[p + 2]! - agora[p + 2]!);
      if (erro < limite * 1.6) continue;
      const tom = 1 + (r() - 0.5) * 0.2;
      const quente = (r() - 0.5) * 14;
      const cor = [m[p]! * tom + quente, m[p + 1]! * tom, m[p + 2]! * tom - quente];
      let [x, y, ax, ay] = [x0, y0, 0, 0];
      const trilha: [number, number][] = [[x, y]];
      const anda = largura * 0.6;
      for (let k = 0; k < alongar + r() * 3; k++) {
        const q = largura * 0.35;
        const gx = luz(x + q, y) - luz(x - q, y), gy = luz(x, y + q) - luz(x, y - q);
        const forca = Math.hypot(gx, gy);
        let [dx, dy] = forca > 5 ? [-gy / forca, gx / forca] : [Math.cos(semente + y / 210), Math.sin(semente + x / 170)];
        if (dx * ax + dy * ay < 0) [dx, dy] = [-dx, -dy];
        if (ax || ay) { dx = dx * 0.55 + ax * 0.45; dy = dy * 0.55 + ay * 0.45; }
        const n = Math.hypot(dx, dy) || 1;
        [ax, ay] = [dx / n, dy / n];
        x += ax * anda;
        y += ay * anda;
        trilha.push([x, y]);
      }
      // Cerdas: fios paralelos, cada um com seu tom, que deixam sulcos na tinta.
      const cerdas = Math.max(3, Math.round(largura / 2.6));
      for (let k = 0; k < cerdas; k++) {
        const lado = (k / (cerdas - 1) - 0.5) * largura;
        const claro = 1 + (r() - 0.5) * 0.26 + (k === 0 ? 0.09 : k === cerdas - 1 ? -0.13 : 0);
        c.strokeStyle = `rgba(${cor.map((v) => Math.max(0, Math.min(255, v * claro)) | 0).join(',')},${0.82 + r() * 0.18})`;
        c.lineWidth = (largura / cerdas) * (1.25 + r() * 0.7);
        c.beginPath();
        const falha = r() < 0.25 ? 1 : 0;
        trilha.slice(0, trilha.length - falha).forEach(([px, py], n) => {
          const [qx, qy] = trilha[Math.min(n + 1, trilha.length - 1)]!;
          const [bx, by] = n ? trilha[n - 1]! : [px, py];
          const t = Math.hypot(qx - bx, qy - by) || 1;
          const [nx, ny] = [-(qy - by) / t, (qx - bx) / t];
          if (n) c.lineTo(px + nx * lado, py + ny * lado);
          else c.moveTo(px + nx * lado, py + ny * lado);
        });
        c.stroke();
      }
    }
    // Entre o pincel médio e o fino, um pano arrasta parte do rosto de lado.
    if (largura === 13) {
      const antes = c.getImageData(0, 0, w, h);
      const d = new ImageData(new Uint8ClampedArray(antes.data), w, h);
      for (let y = 0; y < h; y++) {
        const faixa = Math.exp(-(((y / h - 0.42 - 0.12 * Math.sin(semente * 2.1)) / 0.085) ** 2)) * puxa * w;
        const falhas = 0.55 + 0.45 * Math.sin(y * 0.31 + Math.sin(y * 0.07) * 5);
        const alcance = faixa * falhas;
        if (alcance < 2) continue;
        for (let x2 = 0; x2 < w; x2++) {
          const meio = Math.exp(-(((x2 / w - 0.5 - 0.1 * Math.cos(semente)) / 0.24) ** 2));
          const de = Math.max(0, Math.min(w - 1, Math.round(x2 - alcance * meio * (semente % 2 ? 1 : -1))));
          for (let k = 0; k < 3; k++) d.data[(y * w + x2) * 4 + k] = antes.data[(y * w + de) * 4 + k]!;
        }
      }
      c.putImageData(d, 0, 0);
      for (let i = 0; i < e.length; i++) if (i % 4 !== 3) e[i] = e[i]! * 0.45 + d.data[i]! * 0.55; // o pincel fino respeita o borrão
    }
  }
  const fim = c.getImageData(0, 0, w, h);
  for (let p = 0; p < fim.data.length; p += 4) {
    const cinza = fim.data[p]! * 0.36 + fim.data[p + 1]! * 0.54 + fim.data[p + 2]! * 0.1;
    for (let k = 0; k < 3; k++) fim.data[p + k] = cinza + (fim.data[p + k]! - cinza) * 0.72;
  }
  return fim;
}

export function capitao(n: number): string {
  const r = CAPITAES[n]!;
  const [w, h] = [720, 900];
  const cor = (x: string) => { const c = new T.Color(x); return new T.Vector3(c.r, c.g, c.b); };
  const cena = new T.Scene();
  const material = new T.ShaderMaterial({
    fragmentShader: FRAG,
    vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    toneMapped: false,
    uniforms: Object.fromEntries(Object.entries({
      tela: new T.Vector2(w, h), semente: n + 1, pele: cor(r.pele), casaco: cor(r.casaco), pelo: cor(r.pelo), corChapeu: cor(r.corChapeu), fundo: cor(r.fundo), brilho: cor(r.brilho),
      barba: r.barba, bigode: r.bigode, cabelo: r.cabelo, queixo: r.queixo, largura: r.largura, nariz: r.nariz, boca: r.boca, giro: r.giro, inclina: r.inclina,
      tapa: r.tapaOlho ? 1 : 0, idade: r.idade, chapeu: r.chapeu, borrao: new T.Vector4(...r.borrao),
    }).map(([k, value]) => [k, { value }])),
  });
  const plano = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  plano.frustumCulled = false;
  cena.add(plano);
  return exportar(pincelar(fotografar(cena, new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), w, h), r.puxa, n + 1), 400, 500, 0.82);
}
