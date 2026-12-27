import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/libre-baskerville/400.css';
import './estilo.css';
import { NOME_MAXIMO, TOTAL_RETRATOS, limparTexto } from './rede/protocolo';
import {
  gerarCodigo,
  guardarNome,
  guardarRetrato,
  guardarSala,
  lerCodigoDoLink,
  lerNome,
  lerRetrato,
  limparSalasVencidas,
  recuperarSala,
  type Papel,
} from './rede/sala';
import { botaoDeAjuda } from './tela/ajuda';
import { el } from './tela/dom';
import { escolherRetrato } from './tela/retratos';
import { abrirSala } from './tela/sala';

const app = document.querySelector<HTMLElement>('#app')!;
let fecharSala: (() => void) | undefined;

function entrar(papel: Papel, codigo: string, nome: string, retrato: number): void {
  guardarNome(nome);
  guardarRetrato(retrato);
  const sala = { codigo, papel, nome, retrato, idJogador: gerarCodigo(), criadaEm: Date.now() };
  guardarSala(sala);
  history.replaceState(null, '', `#sala=${codigo}`);
  fecharSala = abrirSala(app, sala, sair);
}

function sair(): void {
  history.replaceState(null, '', location.pathname);
  mostrar();
}

function telaDeNome(convite: string | null): void {
  const campo = el('input', {
    id: 'nome',
    name: 'nome',
    maxlength: String(NOME_MAXIMO),
    autocomplete: 'nickname',
    required: '',
    'aria-describedby': 'erro-nome',
  });
  campo.value = lerNome();
  let retrato = lerRetrato(TOTAL_RETRATOS);
  const erro = el('p', { id: 'erro-nome', class: 'erro', role: 'alert' });

  const formulario = el(
    'form',
    {
      novalidate: '',
      submit: (evento) => {
        evento.preventDefault();
        const nome = limparTexto(campo.value, NOME_MAXIMO);
        if (!nome) {
          erro.textContent = 'Escreva como você quer ser chamado.';
          campo.focus();
          return;
        }
        if (convite) entrar('convidado', convite, nome, retrato);
        else entrar('anfitriao', gerarCodigo(), nome, retrato);
      },
    },
    el('label', { for: 'nome' }, 'Seu nome'),
    campo,
    erro,
    escolherRetrato(retrato, (n) => (retrato = n)),
    el('div', { class: 'linha' }, el('button', { class: 'principal' }, convite ? 'Entrar na partida' : 'Criar partida'), botaoDeAjuda()),
  );

  app.replaceChildren(
    el(
      'section',
      { class: 'painel inicio' },
      el('h1', {}, 'Batalha Naval'),
      el(
        'p',
        {},
        convite
          ? 'Você foi convidado para uma partida.'
          : 'Crie uma partida e mande o link para um amigo. Sem cadastro.',
      ),
      formulario,
      el(
        'p',
        { class: 'nota' },
        'A conexão é direta entre os dois navegadores, e um pode descobrir o endereço IP do outro. Jogue com quem você conhece.',
      ),
    ),
  );
}

function mostrar(): void {
  fecharSala?.();
  fecharSala = undefined;
  const codigo = lerCodigoDoLink(location.hash);
  const guardada = codigo ? recuperarSala(codigo) : null;
  if (guardada) fecharSala = abrirSala(app, guardada, sair);
  else telaDeNome(codigo);
}

limparSalasVencidas();
window.addEventListener('hashchange', mostrar);
mostrar();
