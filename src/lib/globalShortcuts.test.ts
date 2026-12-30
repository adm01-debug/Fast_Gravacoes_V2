import { describe, expect, it } from 'vitest';
import { GLOBAL_NAV_SHORTCUTS, matchGlobalShortcut } from './globalShortcuts';

describe('GLOBAL_NAV_SHORTCUTS — mapa unico da ajuda e do handler (A.18.92)', () => {
  it('toda tecla exibida na ajuda e reconhecida pelo handler', () => {
    for (const shortcut of GLOBAL_NAV_SHORTCUTS) {
      for (const key of shortcut.keys) {
        const event = { altKey: true, key: key.length === 1 ? key.toUpperCase() : key };
        expect(matchGlobalShortcut(event)?.action).toBe(shortcut.action);
      }
    }
  });

  it('sem Alt ou tecla fora do mapa nao dispara atalho global', () => {
    expect(matchGlobalShortcut({ altKey: false, key: 'h' })).toBeUndefined();
    expect(matchGlobalShortcut({ altKey: true, key: 'z' })).toBeUndefined();
  });
});
