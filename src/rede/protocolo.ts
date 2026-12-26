// Formatos e validação das mensagens. Ver docs/04-multiplayer.md, seção 3.

export const VERSAO_PROTOCOLO = 1;
export const TAMANHO_MAXIMO = 64 * 1024;
export const NOME_MAXIMO = 20;
export const TEXTO_MAXIMO = 200;

export type MotivoRecusa = 'sala-cheia' | 'versao';

export type Mensagem =
  | { tipo: 'ola'; dados: { nome: string; idJogador: string } }
  | { tipo: 'recusa'; dados: { motivo: MotivoRecusa } }
  | { tipo: 'sinal'; dados: { ultimoSeq: number; hora: number; resposta: boolean } }
  | { tipo: 'teste'; dados: { texto: string } };

export type Envelope = Mensagem & { v: number; seq: number };

export type Leitura =
  | { ok: true; envelope: Envelope }
  | { ok: false; motivo: 'versao' | 'invalida' };

const INVALIDA: Leitura = { ok: false, motivo: 'invalida' };

export function escreverMensagem(mensagem: Mensagem, seq: number): string {
  return JSON.stringify({ v: VERSAO_PROTOCOLO, seq, ...mensagem });
}

/** Tira caracteres de controle e espaços repetidos, e limita o tamanho. */
export function limparTexto(texto: string, maximo: number): string {
  const limpo = texto.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trim();
  return [...limpo].slice(0, maximo).join('').trim();
}

function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function ehContador(valor: unknown): valor is number {
  return Number.isSafeInteger(valor) && (valor as number) >= 0;
}

/** Tudo o que vem do rival passa por aqui antes de ser usado. */
export function lerMensagem(bruto: unknown): Leitura {
  if (typeof bruto !== 'string' || bruto.length > TAMANHO_MAXIMO) return INVALIDA;

  let valor: unknown;
  try {
    valor = JSON.parse(bruto);
  } catch {
    return INVALIDA;
  }
  if (!ehObjeto(valor) || !ehContador(valor.v)) return INVALIDA;

  // A recusa é lida em qualquer versão, para que o motivo chegue a quem está desatualizado.
  if (valor.v !== VERSAO_PROTOCOLO && valor.tipo !== 'recusa') return { ok: false, motivo: 'versao' };
  if (!ehContador(valor.seq) || !ehObjeto(valor.dados)) return INVALIDA;

  const mensagem = lerDados(valor.tipo, valor.dados);
  return mensagem ? { ok: true, envelope: { v: valor.v, seq: valor.seq, ...mensagem } } : INVALIDA;
}

function lerDados(tipo: unknown, dados: Record<string, unknown>): Mensagem | null {
  switch (tipo) {
    case 'ola': {
      if (typeof dados.nome !== 'string' || typeof dados.idJogador !== 'string') return null;
      if (!/^[a-z0-9]{16}$/.test(dados.idJogador)) return null;
      const nome = limparTexto(dados.nome, NOME_MAXIMO);
      return nome ? { tipo, dados: { nome, idJogador: dados.idJogador } } : null;
    }
    case 'recusa':
      return dados.motivo === 'sala-cheia' || dados.motivo === 'versao'
        ? { tipo, dados: { motivo: dados.motivo } }
        : null;
    case 'sinal':
      return ehContador(dados.ultimoSeq) && ehContador(dados.hora) && typeof dados.resposta === 'boolean'
        ? { tipo, dados: { ultimoSeq: dados.ultimoSeq, hora: dados.hora, resposta: dados.resposta } }
        : null;
    case 'teste': {
      if (typeof dados.texto !== 'string') return null;
      const texto = limparTexto(dados.texto, TEXTO_MAXIMO);
      return texto ? { tipo, dados: { texto } } : null;
    }
    default:
      return null;
  }
}
