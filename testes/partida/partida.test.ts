import { describe, expect, it } from 'vitest';
import { FOLGA, type Salvo } from '../../src/partida/partida';
import { lerMensagem } from '../../src/rede/protocolo';
import { NAVIOS, TEMPO_TURNO, TOTAL_CASAS } from '../../src/regras/constantes';
import { casaDe, casasDa, ehNavio } from '../../src/regras/pecas';
import { mesa } from '../mesa';

describe('partida entre dois lados', () => {
  it('T-05: os dois concordam sobre quem começa, e a revanche inverte', () => {
    const comecou = new Set<number>();
    for (let s = 0; s < 30; s++) {
      const m = mesa(s).comecar();
      expect(m.lados.filter((p) => p.minhaVez)).toHaveLength(1);
      comecou.add(m.daVez);
    }
    expect(comecou.size).toBe(2); // o lacre usa sorteio real, então os dois lados aparecem

    const m = mesa().comecar();
    const primeiro = m.daVez;
    m.jogarAteOFim();
    m.lados[0]!.pedirRevanche();
    m.entregar();
    expect(m.lados[1]!.estado.fase).toBe('fim');
    m.lados[1]!.pedirRevanche();
    m.entregar();
    m.comecar();
    expect(m.lados.map((p) => p.estado.numero)).toEqual([2, 2]);
    expect(m.daVez).toBe(1 - primeiro);
    m.jogarAteOFim();
    m.conferirIguais();
  });

  it('T-04: o prazo do posicionamento deixa os dois prontos', () => {
    const m = mesa();
    m.agora += 89_000;
    m.lados.forEach((p) => p.tique());
    expect(m.lados[0]!.pronto).toBe(false);
    m.agora += 1_000;
    m.lados.forEach((p) => p.tique());
    m.entregar();
    expect(m.lados[0]!.estado.fase).toBe('batalha');
  });

  it('T-06: no primeiro turno só três navios miram', () => {
    const m = mesa().comecar();
    const p = m.lados[m.daVez]!;
    expect(NAVIOS.map((id, i) => p.mirar(id, casaDe(i)))).toEqual([
      null,
      null,
      null,
      ...Array(3).fill('No primeiro turno, só 3 navios atiram.'),
    ]);
    p.desmirar('cruzador');
    expect(p.mirar('corveta', casaDe(50))).toBeNull();
    expect(p.mirar('fragata', casaDe(50))).not.toBeNull();
  });

  it('T-08: ao zerar, dispara o que foi mirado; sem mira, passa a vez', () => {
    const m = mesa().comecar();
    const lado = m.daVez;
    m.lados[lado]!.mirar('corveta', casaDe(0));
    m.lados[lado]!.mirar('fragata', casaDe(1));
    m.agora += TEMPO_TURNO + FOLGA - 1_000;
    m.lados[lado]!.tique();
    expect(m.lados[lado]!.minhaVez).toBe(true);
    m.agora += 1_000;
    m.lados[lado]!.tique();
    m.entregar();
    expect(m.lados[lado]!.estado.lances[0]).toMatchObject({ porTempo: true, ordens: [{}, {}] });
    expect(m.daVez).toBe(1 - lado);

    m.agora += TEMPO_TURNO + FOLGA;
    m.lados[1 - lado]!.tique();
    m.entregar();
    expect(m.lados[lado]!.estado.lances[1]).toMatchObject({ porTempo: true, ordens: [] });
    expect(m.lados[lado]!.estado.fase).toBe('batalha');
    expect(m.daVez).toBe(lado);
  });

  it('T-43: recarregar não reinicia o prazo nem perde as miras; uma queda congela o relógio', () => {
    const m = mesa().comecar();
    const lado = m.daVez;
    m.lados[lado]!.mirar('corveta', casaDe(9));
    m.agora += 40_000;
    m.cair();
    m.abrir(lado);
    m.agora += 3_000;
    m.ligar();
    expect(m.lados[lado]!.restante).toBe(TEMPO_TURNO + FOLGA - 43_000);
    expect(m.lados[lado]!.miras.get('corveta')).toEqual({ acao: 'padrao', casa: casaDe(9) });

    m.cair();
    m.agora += 100_000;
    m.lados[lado]!.tique();
    expect(m.lados[lado]!.minhaVez).toBe(true);
    m.ligar();
    expect(m.lados[lado]!.restante).toBe(TEMPO_TURNO + FOLGA - 43_000);
  });

  it('T-35: desistir encerra; três turnos vazios liberam o rival, sem forçar', () => {
    const d = mesa().comecar();
    d.lados[0]!.desistir();
    d.entregar();
    expect(d.lados.map((p) => p.estado.fim)).toEqual([
      { vencedor: 'rival', motivo: 'desistencia' },
      { vencedor: 'eu', motivo: 'desistencia' },
    ]);

    const m = mesa().comecar();
    const parado = m.daVez;
    const ativo = m.lados[1 - parado]!;
    for (let n = 0; n < 3; n++) {
      expect(ativo.podeEncerrar).toBeNull();
      m.agora += TEMPO_TURNO + FOLGA;
      m.lados[parado]!.tique();
      m.entregar();
      if (n < 2) {
        ativo.atirar(); // passar por vontade própria não conta como inatividade
        m.entregar();
      }
    }
    expect(ativo.estado.fase).toBe('batalha');
    expect(ativo.podeEncerrar).toBe('inatividade');
    expect(m.lados[parado]!.podeEncerrar).toBeNull();
    ativo.encerrarPorAusencia();
    m.entregar();
    expect(m.lados[parado]!.estado.fim).toEqual({ vencedor: 'rival', motivo: 'inatividade' });
  });

  it('R-45: a ausência soma até 3 minutos, e dois pedidos cruzados não dão vitória a ninguém', () => {
    const m = mesa().comecar();
    m.cair();
    m.agora += 100_000;
    m.ligar();
    m.entregar();
    m.cair();
    m.agora += 79_000;
    expect(m.lados[0]!.podeEncerrar).toBeNull();
    m.agora += 1_000;
    expect(m.lados[0]!.podeEncerrar).toBe('queda');
    m.lados[0]!.encerrarPorAusencia();
    m.lados[1]!.encerrarPorAusencia();
    expect(m.lados[0]!.estado.fim!.vencedor).toBe('eu');
    m.ligar();
    m.entregar();
    expect(m.lados.map((p) => p.estado.fim!.vencedor)).toEqual([null, null]);
  });

  it('T-44: frota trocada depois do lacre e "água" mentirosa aparecem na conferência', () => {
    const troca = mesa().comecar();
    troca.adulterar = (lado, m) =>
      lado === 0 && m.tipo === 'revelar'
        ? { ...m, dados: { ...m.dados, frota: m.dados.frota.map((p) => (p.id === 'corveta' ? { ...p, o: p.o === 'h' ? 'v' : 'h', l: 0, c: 0 } : p)) } }
        : m;
    troca.jogarAteOFim();
    expect(troca.lados[1]!.estado.conferencia).toEqual([0]);
    expect(troca.lados[0]!.estado.conferencia).toEqual([]);

    const mentira = mesa().comecar();
    if (mentira.daVez === 1) {
      mentira.lados[1]!.atirar();
      mentira.entregar();
    }
    const alvo = mentira.lados[1]!.frota.find((p) => p.id === 'corveta')!;
    const turno = mentira.lados[0]!.estado.turno;
    mentira.adulterar = (lado, m) =>
      lado === 1 && m.tipo === 'resultado' && m.dados.turno === turno
        ? { ...m, dados: { ...m.dados, efeitos: m.dados.efeitos.map((e) => ({ ...e, casas: e.casas.map(({ l, c }) => ({ l, c, estado: 'agua' as const })) })) } }
        : m;
    mentira.lados[0]!.mirar('fragata', alvo);
    mentira.lados[0]!.atirar();
    mentira.entregar();
    mentira.lados[1]!.desistir();
    mentira.entregar();
    expect(mentira.lados[0]!.estado.conferencia).toEqual([turno]);
  });

  it('T-45: jogada fora da vez interrompe sem dar vitória', () => {
    const m = mesa().comecar();
    const vez = m.daVez;
    const seq = (JSON.parse(m.memoria[vez]!) as Salvo).eventos.filter((e) => e.de === 'rival').length + 1;
    m.lados[vez]!.receber({ v: 3, seq, tipo: 'ataque', dados: { turno: 1, porTempo: false, numero: '0'.repeat(64), ordens: [] } });
    expect(m.lados[vez]!.estado.fim).toEqual({ vencedor: null, motivo: 'invalida' });
  });

  /** Dá energia aos dois lados sem jogar vários turnos; a conferência acusaria, então não vai até o fim. */
  const energizar = (m: ReturnType<typeof mesa>) => {
    for (const p of m.lados) for (const id of NAVIOS) p.estado.energia[id] = 1000;
  };

  it('T-24: o Pulso pula o turno do rival, que não ganha o bônus da espera', () => {
    const m = mesa().comecar();
    const eu = m.lados[m.daVez]!;
    const rival = m.lados[1 - m.daVez]!;
    energizar(m);
    for (const id of NAVIOS) rival.estado.energia[id] = 0;
    expect(eu.mirar('porta_avioes', casaDe(0), 'pulso')).toBeNull();
    eu.atirar();
    m.entregar();
    expect([eu.minhaVez, rival.minhaVez, eu.estado.turno, rival.estado.turno]).toEqual([true, false, 3, 3]);
    expect(eu.energia.porta_avioes).toBe(0);
    expect(Object.values(rival.energia)).toEqual([0, 0, 0, 0, 0, 0]);
    eu.atirar();
    m.entregar();
    expect(rival.minhaVez).toBe(true);
  });

  it('T-32: escudo não cobre a Corveta, sobrevive à recarga e o segundo substitui o primeiro', () => {
    const m = mesa().comecar();
    const lado = m.daVez;
    energizar(m);
    const eu = m.lados[lado]!;
    const corveta = eu.frota.find((p) => p.id === 'corveta')!;
    expect(eu.mirar('corveta', corveta, 'escudo')).toBe('O escudo não pode cobrir a própria Corveta.');
    const longe = { l: corveta.l > 6 ? 2 : 11, c: 5 };
    expect(eu.mirar('corveta', longe, 'escudo')).toBeNull();
    eu.atirar();
    m.entregar();
    expect(eu.estado.defesa.escudo).toMatchObject({ resta: 5 });
    expect(m.lados[1 - lado]!.estado.visao.escudo).toBe(5);
    expect(m.enviado[lado]!.at(-1)).not.toContain(`"l":${longe.l},"c":5`);

    const rival = m.lados[1 - lado]!;
    rival.mirar('fragata', longe);
    rival.atirar();
    m.entregar();
    expect(rival.estado.lances.at(-1)!.resultado.efeitos[0]!.casas[0]!.estado).toBe('escudo');
    expect(rival.estado.visao.marcas[longe.l * 14 + 5]).toBeNull();
    expect(eu.estado.defesa.escudo!.resta).toBe(4);

    eu.estado.energia.corveta = 1000;
    expect(eu.mirar('corveta', { l: longe.l, c: 9 }, 'escudo')).toBeNull();
    eu.atirar();
    m.entregar();
    expect(eu.estado.defesa.escudo).toMatchObject({ resta: 5 });
    expect(eu.estado.defesa.escudo!.casas).toContain(longe.l * 14 + 9);
  });

  it('T-14 (partida): especial sem energia é recusado, e a conferência acusa quem burlar', () => {
    const m = mesa().comecar();
    const lado = m.daVez;
    const eu = m.lados[lado]!;
    expect(eu.mirar('cruzador', casaDe(50), 'artilharia')).toBe('Energia insuficiente.');
    eu.estado.energia.cruzador = 50;
    expect(eu.mirar('cruzador', casaDe(50), 'artilharia')).toBeNull();
    eu.atirar();
    m.entregar();
    eu.desistir();
    m.entregar();
    expect(m.lados[1 - lado]!.estado.conferencia).toEqual([1]);
    expect(eu.estado.conferencia).toEqual([]);
  });

  it('T-47: nada do que é enviado antes do fim mostra posição ainda não descoberta', () => {
    const m = mesa(3).comecar();
    m.jogarAteOFim();
    for (const lado of [0, 1]) {
      const frota = m.lados[lado]!.frota;
      const abertas = new Set<number>();
      for (const texto of m.enviado[lado]!) {
        const leitura = lerMensagem(texto);
        if (!leitura.ok) throw new Error('ilegível');
        const { tipo, dados } = leitura.envelope;
        if (tipo === 'revelar') break;
        expect(texto).not.toMatch(/"sal"/);
        if (tipo !== 'resultado') {
          if (!texto.includes('"missil"')) expect(texto).not.toMatch(/"id"/); // o Míssil entrega a Fragata (R-37)
          continue;
        }
        for (const e of dados.efeitos) {
          for (const c of e.casas) if (c.estado !== 'escudo') abertas.add(c.l * 14 + c.c);
          for (const p of e.afundados) expect(casasDa(p).every((i) => abertas.has(i))).toBe(true);
        }
        for (const b of dados.boias) expect(abertas.has(b.l * 14 + b.c)).toBe(true);
      }
      expect(frota.filter((p) => ehNavio(p.id))).toHaveLength(6);
      expect(abertas.size).toBeLessThanOrEqual(TOTAL_CASAS);
    }
  });
});
