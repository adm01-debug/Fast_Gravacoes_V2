import { describe, it, expect } from 'vitest';
import {
  canTransition,
  getValidTransitions,
  assertTransition,
} from './jobStateMachine';

describe('jobStateMachine', () => {
  describe('canTransition', () => {
    it('permite fluxo padrão: queue → scheduled → ready → production → finished', () => {
      expect(canTransition('queue', 'scheduled')).toBe(true);
      expect(canTransition('scheduled', 'ready')).toBe(true);
      expect(canTransition('ready', 'production')).toBe(true);
      expect(canTransition('production', 'finished')).toBe(true);
    });

    it('bloqueia transições ilegais críticas', () => {
      expect(canTransition('finished', 'queue')).toBe(false);
      expect(canTransition('finished', 'production')).toBe(false);
      expect(canTransition('queue', 'production')).toBe(false);
      expect(canTransition('queue', 'finished')).toBe(false);
      expect(canTransition('paused', 'finished')).toBe(false);
    });

    it('permite cancelamento a partir de qualquer estado não-terminal', () => {
      const nonTerminal = ['queue', 'scheduled', 'ready', 'production', 'paused', 'delayed', 'rework'] as const;
      for (const s of nonTerminal) {
        expect(canTransition(s, 'cancelled')).toBe(true);
      }
    });

    it('cancelled pode ser re-enfileirado (recuperação)', () => {
      expect(canTransition('cancelled', 'queue')).toBe(true);
      expect(canTransition('cancelled', 'production')).toBe(false);
    });

    it('finished é terminal: nem packaging segue depois dele (Etapa 109)', () => {
      expect(getValidTransitions('finished')).toEqual([]);
      expect(canTransition('finished', 'packaging')).toBe(false);
    });

    it('buffer e packaging não são destino de nenhum status (Etapa 109)', () => {
      const todos = [
        'queue', 'scheduled', 'ready', 'production', 'paused',
        'delayed', 'rework', 'finished', 'cancelled', 'buffer', 'packaging',
      ] as const;
      for (const from of todos) {
        expect(canTransition(from, 'buffer')).toBe(false);
        expect(canTransition(from, 'packaging')).toBe(false);
      }
    });

    it('buffer e packaging não são origem de nenhuma transição (Etapa 109)', () => {
      expect(getValidTransitions('buffer')).toEqual([]);
      expect(getValidTransitions('packaging')).toEqual([]);
      expect(canTransition('buffer', 'ready')).toBe(false);
      expect(canTransition('buffer', 'cancelled')).toBe(false);
      expect(canTransition('packaging', 'finished')).toBe(false);
      expect(canTransition('packaging', 'cancelled')).toBe(false);
    });

    it('production pode pausar, atrasar, retrabalhar ou finalizar', () => {
      expect(canTransition('production', 'paused')).toBe(true);
      expect(canTransition('production', 'delayed')).toBe(true);
      expect(canTransition('production', 'rework')).toBe(true);
      expect(canTransition('production', 'finished')).toBe(true);
    });
  });

  describe('assertTransition', () => {
    it('não lança em transição válida', () => {
      expect(() => assertTransition('queue', 'scheduled')).not.toThrow();
    });

    it('lança mensagem clara em transição inválida', () => {
      expect(() => assertTransition('finished', 'queue')).toThrow(/Transição inválida/);
      expect(() => assertTransition('finished', 'queue')).toThrow(/nenhuma \(estado terminal\)/);
    });

    it('recusa transição para buffer e para packaging (Etapa 109)', () => {
      expect(() => assertTransition('finished', 'packaging')).toThrow(/"finished" → "packaging"/);
      expect(() => assertTransition('production', 'packaging')).toThrow(/Transição inválida/);
      expect(() => assertTransition('ready', 'buffer')).toThrow(/Transição inválida/);
    });

    it('mensagem lista transições válidas disponíveis', () => {
      expect(() => assertTransition('queue', 'production')).toThrow(/scheduled/);
    });
  });

  // Etapa 256: o ciclo que o negocio vende (pedido -> producao -> embalagem ->
  // expedicao) precisa ser percorrido inteiro, na ordem real de operacao, e nao
  // so par a par. Se uma transicao do meio cair, o Kanban trava no meio do turno.
  describe('ciclo completo da OS (Etapa 256)', () => {
    it('percorre agendar -> iniciar -> pausar -> retomar -> concluir', () => {
      const ciclo = ['scheduled', 'production', 'paused', 'production', 'finished'] as const;
      let atual: (typeof ciclo)[number] | 'queue' = 'queue';
      for (const proximo of ciclo) {
        expect(() => assertTransition(atual, proximo)).not.toThrow();
        atual = proximo;
      }
      expect(atual).toBe('finished');
      expect(getValidTransitions('finished')).toEqual([]);
    });

    it('depois de finished nao ha proximo passo: embalagem vem do gatilho, nao do status', () => {
      expect(canTransition('finished', 'finished')).toBe(false);
      expect(canTransition('finished', 'rework')).toBe(false);
      expect(getValidTransitions('finished')).toHaveLength(0);
    });

    it('pausado so volta para producao ou cancela (sem atalho para finished)', () => {
      expect(getValidTransitions('paused')).toEqual(['production', 'cancelled']);
      expect(canTransition('paused', 'finished')).toBe(false);
    });
  });
  // Esperas de arte e material: a OS existe, mas ainda nao pode comecar. Fora de
  // 'queue' ela nao conta tempo de fila; o relogio comeca na volta para a fila.
  describe('esperas de arte e material', () => {
    it.each(['queue', 'scheduled', 'ready'] as const)('%s pode entrar nas duas esperas', (origem) => {
      expect(canTransition(origem, 'waiting_art')).toBe(true);
      expect(canTransition(origem, 'waiting_material')).toBe(true);
    });

    it.each(['production', 'paused', 'delayed', 'rework', 'finished', 'cancelled'] as const)(
      '%s nao entra em espera (so antes de comecar)',
      (origem) => {
        expect(canTransition(origem, 'waiting_art')).toBe(false);
        expect(canTransition(origem, 'waiting_material')).toBe(false);
      },
    );

    it('a saida da espera e a fila, a outra espera ou o cancelamento: nunca direto para a producao', () => {
      expect(getValidTransitions('waiting_art')).toEqual(['queue', 'waiting_material', 'cancelled']);
      expect(getValidTransitions('waiting_material')).toEqual(['queue', 'waiting_art', 'cancelled']);
      for (const espera of ['waiting_art', 'waiting_material'] as const) {
        expect(canTransition(espera, 'production')).toBe(false);
        expect(canTransition(espera, 'ready')).toBe(false);
        expect(canTransition(espera, 'scheduled')).toBe(false);
      }
    });

    it('percorre fila -> aguardando arte -> aguardando material -> fila -> no jeito -> producao', () => {
      const ciclo = ['waiting_art', 'waiting_material', 'queue', 'ready', 'production'] as const;
      let atual: (typeof ciclo)[number] = 'queue';
      for (const proximo of ciclo) {
        expect(() => assertTransition(atual, proximo)).not.toThrow();
        atual = proximo;
      }
    });
  });
});
