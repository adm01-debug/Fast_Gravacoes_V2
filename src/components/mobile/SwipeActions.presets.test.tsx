import { describe, it, expect, vi } from 'vitest';
import { SwipeActionPresets } from './SwipeActions';

describe('SwipeActionPresets', () => {
  it('o preset de restaurar devolve o atalho esperado e dispara o callback', () => {
    const onRestore = vi.fn();
    const preset = SwipeActionPresets.restore(onRestore);

    expect(preset.id).toBe('restore');
    expect(preset.label).toBe('Restaurar');
    expect(preset.bgColor).toBeTruthy();
    expect(preset.icon).toBeTruthy();

    preset.onAction();
    expect(onRestore).toHaveBeenCalledTimes(1);
  });
});
