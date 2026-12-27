import type { Autor, MotivoFim } from '../partida/estado';
import { el } from './dom';
import { retratoDe } from './retratos';
import { controleDeSom, tocar } from './som';
import { meuQuadro, quadroInimigo } from './quadros';
import { Tabuleiro } from './tabuleiro';
import type { Contexto, Vista } from './vista';

function explicar(motivo: MotivoFim, venci: boolean, rival: string): string {
  switch (motivo) {
    case 'frota':
      return venci ? `Você afundou os 6 navios de ${rival}.` : `${rival} afundou os seus 6 navios.`;
    case 'desistencia':
      return venci ? `${rival} desistiu.` : 'Você desistiu.';
    case 'inatividade':
      return venci ? `${rival} ficou parado por vários turnos.` : 'Você ficou vários turnos sem mirar.';
    case 'queda':
      return venci ? `${rival} ficou tempo demais fora da sala.` : 'Você ficou tempo demais fora da sala.';
    case 'invalida':
      return 'Chegou uma jogada que não segue as regras. Recarreguem a página antes de jogar de novo.';
  }
}

export function telaFim({ partida, rival, retrato, sair }: Contexto): Vista {
  const inimigo = new Tabuleiro('Frota inimiga');
  const meu = new Tabuleiro('Sua frota');
  const conferencia = el('p', { class: 'conferencia', role: 'status' });
  const revanche = el('button', { type: 'button', class: 'principal', click: () => partida.pedirRevanche() });
  const { fim, lances } = partida.estado;
  const venci = fim?.vencedor === 'eu';

  tocar([venci ? 'vitoria' : 'derrota', 350]);

  const conta = (autor: Autor) => {
    const casas = lances
      .filter((x) => x.autor === autor)
      .flatMap((x) => x.resultado.efeitos.flatMap((e) => e.casas))
      .filter((c) => c.estado !== 'escudo');
    const acertos = casas.filter((c) => c.estado === 'acerto').length;
    return `${acertos} de ${casas.length} casas${casas.length ? ` (${Math.round((acertos / casas.length) * 100)}%)` : ''}`;
  };

  const raiz = el(
    'div',
    { class: 'mesa fim', 'data-resultado': !fim?.vencedor ? 'nenhum' : venci ? 'vitoria' : 'derrota' },
    el(
      'aside',
      { class: 'painel' },
      el('div', { class: 'capitaes-do-fim' }, retratoDe(retrato('eu'), venci || !fim?.vencedor ? '' : 'perdeu'), retratoDe(retrato('rival'), venci ? 'perdeu' : '')),
      el('h1', {}, !fim?.vencedor ? 'Sem vencedor' : venci ? 'Vitória' : 'Derrota'),
      el('p', {}, fim ? (!fim.vencedor && fim.motivo === 'queda' ? 'Os dois lados perderam o contato por tempo demais.' : explicar(fim.motivo, venci, rival())) : ''),
      el(
        'dl',
        {},
        el('div', {}, el('dt', {}, 'Turnos'), el('dd', {}, String(lances.length))),
        el('div', {}, el('dt', {}, 'Seus acertos'), el('dd', {}, conta('eu'))),
        el('div', {}, el('dt', {}, `Acertos de ${rival()}`), el('dd', {}, conta('rival'))),
      ),
      conferencia,
      el('div', { class: 'linha acoes' }, revanche, el('button', { type: 'button', click: sair }, 'Sair da sala')),
      controleDeSom(),
    ),
    inimigo.raiz,
    meu.raiz,
  );

  return {
    raiz,
    pulsar: () => {},
    atualizar: () => {
      const { estado } = partida;
      if (estado.fase !== 'fim') return;
      document.title = 'Fim de jogo · Batalha Naval';
      inimigo.atualizar({ ...quadroInimigo(estado), plana: true });
      meu.atualizar({ ...meuQuadro(estado), plana: true });
      const { conferencia: c } = estado;
      conferencia.dataset.certa = String(c ? !c.length : '');
      conferencia.textContent = !c
        ? 'Partida ainda não conferida: falta o rival revelar a frota.'
        : !c.length
          ? 'Partida conferida: as respostas do rival batem com a frota lacrada.'
          : c[0] === 0
            ? 'Atenção: a frota revelada não é a que foi lacrada no início.'
            : `Atenção: as respostas do rival não conferem nos turnos ${c.join(', ')}.`;
      revanche.disabled = estado.revanche.eu;
      revanche.textContent = estado.revanche.eu
        ? `Esperando ${rival()}…`
        : estado.revanche.rival
          ? 'Aceitar revanche'
          : 'Pedir revanche';
    },
  };
}
