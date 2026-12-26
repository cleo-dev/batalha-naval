// Código da sala, link de convite e memória local de quem está em qual sala.

export type Papel = 'anfitriao' | 'convidado';

export type Sala = {
  codigo: string;
  papel: Papel;
  nome: string;
  idJogador: string;
  /** Preenchido no anfitrião depois do primeiro convidado: a sala fica presa a ele. */
  idRival?: string;
  criadaEm: number;
};

// 32 símbolos, sem os que se confundem (0/o, 1/l), para que cada byte vire um símbolo sem viés.
const ALFABETO = 'abcdefghijkmnpqrstuvwxyz23456789';
const VALIDADE = 24 * 60 * 60 * 1000;
const CHAVE = 'batalha-naval:sala:';
const CHAVE_NOME = 'batalha-naval:nome';

export function gerarCodigo(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => ALFABETO[b & 31]).join('');
}

export function lerCodigoDoLink(hash: string): string | null {
  return /^#sala=([a-km-np-z2-9]{16})$/.exec(hash)?.[1] ?? null;
}

export function montarLink(codigo: string, endereco: string): string {
  const url = new URL(endereco);
  url.hash = `sala=${codigo}`;
  return url.toString();
}

export function guardarSala(sala: Sala): void {
  try {
    localStorage.setItem(CHAVE + sala.codigo, JSON.stringify(sala));
  } catch {
    // Sem armazenamento (modo restrito), a partida funciona, mas não sobrevive a recarregar a página.
  }
}

export function recuperarSala(codigo: string, agora = Date.now()): Sala | null {
  try {
    const sala = JSON.parse(localStorage.getItem(CHAVE + codigo) ?? 'null') as Sala | null;
    return sala && agora - sala.criadaEm < VALIDADE ? sala : null;
  } catch {
    return null;
  }
}

export function esquecerSala(codigo: string): void {
  try {
    localStorage.removeItem(CHAVE + codigo);
  } catch {
    // Nada a apagar.
  }
}

export function limparSalasVencidas(agora = Date.now()): void {
  try {
    for (const chave of Object.keys(localStorage)) {
      if (!chave.startsWith(CHAVE)) continue;
      if (!recuperarSala(chave.slice(CHAVE.length), agora)) localStorage.removeItem(chave);
    }
  } catch {
    // Sem armazenamento, nada a limpar.
  }
}

export function lerNome(): string {
  try {
    return localStorage.getItem(CHAVE_NOME) ?? '';
  } catch {
    return '';
  }
}

export function guardarNome(nome: string): void {
  try {
    localStorage.setItem(CHAVE_NOME, nome);
  } catch {
    // O nome só não será lembrado.
  }
}
