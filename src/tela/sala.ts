import { Conexao, type Estado, type Rota } from '../rede/conexao';
import { TEXTO_MAXIMO, limparTexto, type MotivoRecusa } from '../rede/protocolo';
import { esquecerSala, montarLink, type Sala } from '../rede/sala';
import { el } from './dom';

const TEXTOS: Record<Estado, [titulo: string, detalhe: string]> = {
  registrando: ['Abrindo a sala…', 'Isso leva alguns segundos.'],
  aguardando: ['Esperando seu amigo', 'Mande o link e deixe esta página aberta.'],
  conectando: ['Conectando…', 'Procurando o caminho entre os dois navegadores.'],
  conectado: ['Conectados', 'A ligação direta está funcionando.'],
  caiu: ['A conexão caiu', 'Tentando religar sozinho. Mantenham as duas páginas abertas.'],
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
    'Ela parece aberta em outra aba. Para testar sozinho, abra o link em uma janela anônima.',
  ],
  recusado: ['Não foi possível entrar', ''],
  incompativel: ['Navegador sem suporte', 'Use uma versão atual do Chrome, Edge, Firefox ou Safari.'],
};

const RECUSAS: Record<MotivoRecusa, string> = {
  'sala-cheia': 'A sala já tem dois jogadores.',
  versao: 'As versões do jogo são diferentes. Os dois devem recarregar a página.',
};

const ROTAS: Record<Rota, string> = {
  local: 'mesma rede',
  direta: 'direta pela internet',
  intermediada: 'por intermediário',
  desconhecida: 'não identificada',
};

const COM_REPETICAO: Estado[] = ['anfitriao-ausente', 'bloqueado', 'sem-encontro', 'codigo-em-uso', 'caiu'];

export function abrirSala(app: HTMLElement, sala: Sala, aoSair: () => void): () => void {
  const titulo = el('h1');
  const detalhe = el('p');
  const situacao = el('div', { role: 'status', class: 'situacao' }, titulo, detalhe);
  const repetir = el('button', { type: 'button', click: () => conexao.tentarAgora() }, 'Tentar agora');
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

  const rival = el('dd', { 'data-teste': 'rival' }, '—');
  const latencia = el('dd', {}, 'medindo…');
  const rota = el('dd', {}, 'medindo…');
  const registro = el('ol', { class: 'registro', 'aria-live': 'polite', 'aria-label': 'Mensagens' });
  const campo = el('input', { id: 'mensagem', maxlength: String(TEXTO_MAXIMO), autocomplete: 'off' });
  const prova = el(
    'div',
    { class: 'prova' },
    el(
      'dl',
      {},
      el('div', {}, el('dt', {}, 'Rival'), rival),
      el('div', {}, el('dt', {}, 'Resposta'), latencia),
      el('div', {}, el('dt', {}, 'Ligação'), rota),
    ),
    el('p', { class: 'nota' }, 'O jogo ainda está em construção. Troquem mensagens para provar a conexão.'),
    registro,
    el(
      'form',
      {
        submit: (evento) => {
          evento.preventDefault();
          const texto = limparTexto(campo.value, TEXTO_MAXIMO);
          if (!texto || !conexao.enviar({ tipo: 'teste', dados: { texto } })) return;
          anotar('Você', texto);
          campo.value = '';
        },
      },
      el('label', { for: 'mensagem' }, 'Mensagem'),
      el('div', { class: 'linha' }, campo, el('button', { class: 'principal' }, 'Enviar')),
    ),
  );

  function anotar(quem: string, texto: string): void {
    registro.append(el('li', {}, el('strong', {}, `${quem}: `), texto));
    while (registro.children.length > 50) registro.firstElementChild?.remove();
    registro.scrollTop = registro.scrollHeight;
  }

  function mostrar(estado: Estado, motivo?: MotivoRecusa): void {
    situacao.dataset.estado = estado;
    titulo.textContent = TEXTOS[estado][0];
    detalhe.textContent = motivo ? RECUSAS[motivo] : TEXTOS[estado][1];
    repetir.hidden = !COM_REPETICAO.includes(estado);
    convite.hidden = sala.papel !== 'anfitriao' || estado === 'conectado' || estado === 'codigo-em-uso';
    prova.hidden = estado !== 'conectado' && estado !== 'caiu';
    // O aviso de rede fica visível durante as novas tentativas, até conectar.
    if (estado === 'bloqueado') aviso.textContent = 'A última tentativa foi barrada pela rede.';
    if (estado === 'conectado') aviso.textContent = '';
  }

  const conexao = new Conexao(sala, {
    aoMudar: mostrar,
    aoConhecerRival: (nome) => (rival.textContent = nome),
    aoReceber: (mensagem) => {
      if (mensagem.tipo === 'teste') anotar(rival.textContent ?? 'Rival', mensagem.dados.texto);
    },
    aoMedir: (ms, tipo) => {
      latencia.textContent = `${ms} ms`;
      rota.textContent = ROTAS[tipo];
    },
  });

  app.replaceChildren(
    el(
      'section',
      { class: 'painel' },
      situacao,
      aviso,
      convite,
      prova,
      el(
        'div',
        { class: 'linha acoes' },
        repetir,
        el(
          'button',
          {
            type: 'button',
            click: () => {
              esquecerSala(sala.codigo);
              aoSair();
            },
          },
          'Sair da sala',
        ),
      ),
    ),
  );
  mostrar('registrando');
  conexao.iniciar();
  return () => conexao.encerrar();
}
