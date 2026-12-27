import { Partida, type Salvo } from '../partida/partida';
import { Conexao, type Estado } from '../rede/conexao';
import type { MotivoRecusa } from '../rede/protocolo';
import { esquecerSala, guardarPartida, guardarSala, montarLink, recuperarPartida, type Sala } from '../rede/sala';
import { botaoDeAjuda } from './ajuda';
import { telaBatalha } from './batalha';
import { el } from './dom';
import { telaFim } from './fim';
import { telaPosicionamento } from './posicionamento';
import { enquadreDaCapa } from './mar';
import { retratoDe } from './retratos';
import { ambiente } from './som';
import { trocar, type Enquadre } from './transicao';
import { animado, telaPequena, type Contexto, type Vista } from './vista';

const TEXTOS: Record<Estado, [titulo: string, detalhe: string]> = {
  registrando: ['Abrindo a sala…', 'Isso leva alguns segundos.'],
  aguardando: ['Esperando seu amigo', 'Mande o link e deixe esta página aberta.'],
  conectando: ['Conectando…', 'Procurando o caminho entre os dois navegadores.'],
  conectado: ['Conectados', ''],
  caiu: ['A conexão caiu', 'O relógio está parado. Tentando religar sozinho.'],
  'anfitriao-ausente': [
    'Quem convidou não está na sala',
    'Peça para a pessoa abrir a página. A entrada é automática quando ela voltar.',
  ],
  bloqueado: [
    'A rede não permitiu a conexão direta',
    'Tente trocar de rede em um dos lados, por exemplo do 4G para o Wi-Fi. Continuo tentando.',
  ],
  'sem-encontro': [
    'O serviço de encontro não respondeu',
    'Confira sua internet. Se ela estiver boa, o serviço pode estar fora do ar. Continuo tentando.',
  ],
  'codigo-em-uso': [
    'Esta sala já está aberta',
    'Ela está em outra aba deste navegador. Feche a outra para continuar aqui. Para testar sozinho, abra o link em uma janela anônima.',
  ],
  recusado: ['Não foi possível entrar', ''],
  incompativel: ['Navegador sem suporte', 'Use uma versão atual do Chrome, Edge, Firefox ou Safari.'],
};

const RECUSAS: Record<MotivoRecusa, string> = {
  'sala-cheia': 'A sala já tem dois jogadores.',
  versao: 'As versões do jogo são diferentes. Os dois devem recarregar a página.',
};

const COM_REPETICAO: Estado[] = ['anfitriao-ausente', 'bloqueado', 'sem-encontro', 'caiu'];

export function abrirSala(app: HTMLElement, sala: Sala, aoSair: () => void): () => void {
  let estado: Estado = 'registrando';
  let motivo: MotivoRecusa | undefined;
  let conexao: Conexao | undefined;
  let partida: Partida | undefined;
  let vista: Vista | undefined;
  let chaveDaVista = '';
  let pulso: ReturnType<typeof setInterval> | undefined;
  let soltarTrava: (() => void) | undefined;
  let adiado: ReturnType<typeof setTimeout> | undefined;
  let fechada = false;

  const espera = telaEspera(sala, () => conexao?.tentarAgora(), sair);
  const faixa = el('div', { class: 'faixa', role: 'alert' });
  const palco = el('div', { class: 'palco' });

  function sair(): void {
    esquecerSala(sala.codigo);
    aoSair();
  }

  const contexto = (p: Partida): Contexto => ({
    partida: p,
    rival: () => sala.nomeRival ?? 'Rival',
    retrato: (quem) => (quem === 'eu' ? sala.retrato : sala.retratoRival) ?? 0,
    conectado: () => estado === 'conectado',
    sair,
  });

  function desenhar(): void {
    if (fechada) return;
    const jogando = partida && sala.nomeRival && estado !== 'recusado' && estado !== 'incompativel';
    if (!jogando) {
      chaveDaVista = '';
      vista = undefined;
      ambiente(false);
      if (!espera.raiz.isConnected || espera.raiz.classList.contains('saindo')) trocar(app, espera.raiz);
      app.className = '';
      espera.mostrar(estado, motivo);
      return;
    }
    const { fase, numero } = partida!.estado;
    const nome = fase === 'sorteando' ? 'posicionando' : fase;
    if (nome === 'fim' && chaveDaVista === `batalha${numero}`) {
      // O último tiro termina de cair antes do resultado.
      vista!.atualizar();
      const falta = vista!.ocupada?.() ?? 0;
      if (falta > 0) {
        clearTimeout(adiado);
        adiado = setTimeout(desenhar, falta);
        return;
      }
    }
    let de: Enquadre | undefined;
    if (chaveDaVista !== `${nome}${numero}`) {
      // Do porto ao posicionamento e dele à batalha, o mapa segue de onde estava.
      const continua = nome === 'posicionando' || (nome === 'batalha' && chaveDaVista === `posicionando${numero}`);
      if (continua && animado()) de = vista?.enquadre?.() ?? enquadreDaCapa();
      chaveDaVista = `${nome}${numero}`;
      const criar = { posicionando: telaPosicionamento, batalha: telaBatalha, fim: telaFim }[nome];
      vista = criar(contexto(partida!));
      ambiente(nome !== 'fim');
      palco.classList.toggle('mesmo-mapa', nome === 'batalha' && !!de);
      trocar(palco, vista.raiz);
      scrollTo(0, 0); // no celular a página é mais alta que a tela
      document.title = 'Batalha Naval';
    }
    if (!palco.isConnected) {
      trocar(app, faixa, palco);
      app.className = 'jogando';
    }
    if (de) vista!.chegar?.(de);
    const [titulo, detalhe] = TEXTOS[estado];
    const texto = estado === 'conectado' ? '' : `${titulo}. ${detalhe}`;
    if (faixa.textContent !== texto) faixa.textContent = texto;
    vista!.atualizar();
  }

  function aoTeclar(evento: KeyboardEvent): void {
    if (!(evento.target instanceof HTMLInputElement) && !document.querySelector('dialog[open]')) vista?.tecla?.(evento);
  }

  function iniciar(): void {
    partida = new Partida(
      {
        anfitriao: sala.papel === 'anfitriao',
        agora: Date.now,
        salvar: (salvo) => guardarPartida(sala.codigo, salvo),
        enviar: (mensagem, seq) => conexao?.enviar(mensagem, seq) ?? false,
        aoMudar: () => partida && desenhar(),
      },
      recuperarPartida(sala.codigo) as Salvo | null,
    );
    conexao = new Conexao(sala, {
      aoMudar: (novo, porque) => {
        const antes = estado;
        estado = novo;
        motivo = porque;
        if (novo === 'conectado') partida!.aoConectar();
        else if (antes === 'conectado') partida!.aoCair();
        desenhar();
      },
      aoConhecerRival: (nome, retrato) => {
        sala.nomeRival = nome;
        sala.retratoRival = retrato;
        guardarSala(sala);
      },
      aoReceber: (envelope) => partida!.receber(envelope),
      aoMedir: () => {},
      aoTique: () => partida!.tique(),
    });
    pulso = setInterval(() => {
      partida!.tique();
      vista?.pulsar();
    }, 250);
    addEventListener('keydown', aoTeclar);
    telaPequena.addEventListener('change', desenhar); // a vista padrão muda com a largura
    conexao.iniciar();
    desenhar();
  }

  desenhar();
  // Só uma aba pode conduzir a partida; duas gravariam por cima uma da outra.
  if (navigator.locks) {
    const demora = setTimeout(() => {
      estado = 'codigo-em-uso';
      desenhar();
    }, 1_500);
    void navigator.locks.request(`batalha-naval:${sala.codigo}`, () => {
      clearTimeout(demora);
      if (fechada) return;
      estado = 'registrando';
      iniciar();
      return new Promise<void>((resolver) => (soltarTrava = resolver));
    });
  } else {
    iniciar();
  }

  return () => {
    fechada = true;
    ambiente(false);
    clearInterval(pulso);
    clearTimeout(adiado);
    removeEventListener('keydown', aoTeclar);
    telaPequena.removeEventListener('change', desenhar);
    conexao?.encerrar();
    soltarTrava?.();
    document.title = 'Batalha Naval';
  };
}

function telaEspera(sala: Sala, tentar: () => void, sair: () => void) {
  const titulo = el('h1');
  const detalhe = el('p');
  const situacao = el('div', { role: 'status', class: 'situacao' }, titulo, detalhe);
  const repetir = el('button', { type: 'button', click: tentar }, 'Tentar agora');
  const aviso = el('p', { class: 'aviso' });
  const link = el('input', {
    id: 'convite',
    readonly: '',
    value: montarLink(sala.codigo, location.href),
    focus: () => link.select(),
  });
  const copiar = el(
    'button',
    {
      type: 'button',
      class: 'principal',
      click: async () => {
        try {
          await navigator.clipboard.writeText(link.value);
          copiar.textContent = 'Copiado';
        } catch {
          link.focus();
          copiar.textContent = 'Copie com Ctrl+C';
        }
        setTimeout(() => (copiar.textContent = 'Copiar convite'), 2_000);
      },
    },
    'Copiar convite',
  );
  const convite = el(
    'div',
    { class: 'convite' },
    el('label', { for: 'convite' }, 'Link de convite'),
    el('div', { class: 'linha' }, link, copiar),
  );
  const raiz = el(
    'section',
    { class: 'painel espera' },
    retratoDe(sala.retrato),
    situacao,
    aviso,
    convite,
    el('div', { class: 'linha acoes' }, repetir, botaoDeAjuda(), el('button', { type: 'button', click: sair }, 'Sair da sala')),
  );
  return {
    raiz,
    mostrar(estado: Estado, motivo?: MotivoRecusa): void {
      titulo.textContent = TEXTOS[estado][0];
      detalhe.textContent = motivo ? RECUSAS[motivo] : TEXTOS[estado][1];
      repetir.hidden = !COM_REPETICAO.includes(estado);
      convite.hidden = sala.papel !== 'anfitriao' || estado === 'codigo-em-uso';
      // O aviso de rede fica visível durante as novas tentativas, até conectar.
      if (estado === 'bloqueado') aviso.textContent = 'A última tentativa foi barrada pela rede.';
    },
  };
}
