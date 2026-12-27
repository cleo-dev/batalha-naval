// Código da sala, link de convite e memória local de quem está em qual sala.

export type Papel = 'anfitriao' | 'convidado';

export type Sala = {
  codigo: string;
  papel: Papel;
  nome: string;
  idJogador: string;
  /** Preenchido no anfitrião depois do primeiro convidado: a sala fica presa a ele. */
  idRival?: string;
  nomeRival?: string;
  retrato?: number;
  retratoRival?: number;
  criadaEm: number;
};

// 32 símbolos, sem os que se confundem (0/o, 1/l), para que cada byte vire um símbolo sem viés.
const ALFABETO = 'abcdefghijkmnpqrstuvwxyz23456789';
const VALIDADE = 24 * 60 * 60 * 1000;
const CHAVE = 'batalha-naval:sala:';
const CHAVE_PARTIDA = 'batalha-naval:partida:';
const CHAVE_NOME = 'batalha-naval:nome';
const CHAVE_RETRATO = 'batalha-naval:retrato';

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
    localStorage.removeItem(CHAVE_PARTIDA + codigo);
  } catch {
    // Nada a apagar.
  }
}

export function limparSalasVencidas(agora = Date.now()): void {
  try {
    for (const chave of Object.keys(localStorage)) {
      const prefixo = [CHAVE, CHAVE_PARTIDA].find((p) => chave.startsWith(p));
      if (prefixo && !recuperarSala(chave.slice(prefixo.length), agora)) localStorage.removeItem(chave);
    }
  } catch {
    // Sem armazenamento, nada a limpar.
  }
}

export function guardarPartida(codigo: string, salvo: { v: number }): void {
  try {
    localStorage.setItem(CHAVE_PARTIDA + codigo, JSON.stringify(salvo));
  } catch {
    // Igual à sala: sem armazenamento, recarregar a página perde a partida.
  }
}

/** Devolve null para partidas gravadas em outro formato. */
export function recuperarPartida(codigo: string): { v: number } | null {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE_PARTIDA + codigo) ?? 'null') as { v: number } | null;
    return salvo?.v === 3 ? salvo : null;
  } catch {
    return null;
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

/** O capitão da última vez, ou um sorteado na primeira. */
export function lerRetrato(total: number): number {
  try {
    const lido = Number(localStorage.getItem(CHAVE_RETRATO) ?? NaN);
    if (Number.isInteger(lido) && lido >= 0 && lido < total) return lido;
  } catch {
    // Vale o sorteio.
  }
  return Math.floor(Math.random() * total);
}

export function guardarRetrato(retrato: number): void {
  try {
    localStorage.setItem(CHAVE_RETRATO, String(retrato));
  } catch {
    // O retrato só não será lembrado.
  }
}
