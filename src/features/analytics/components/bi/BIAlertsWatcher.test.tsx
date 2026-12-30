import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import { BIAlertsWatcher } from './BIAlertsWatcher';

// A.10.33: o watcher de BI e o gancho dos alertas de OEE no app.
const { alertasOEE } = vi.hoisted(() => ({ alertasOEE: vi.fn() }));
vi.mock('@/features/production', () => ({ useOEEAlerts: alertasOEE }));

describe('BIAlertsWatcher (A.10.33)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('liga os alertas de OEE ao montar e nao renderiza nada', () => {
    const { container } = render(<BIAlertsWatcher />);
    expect(alertasOEE).toHaveBeenCalledTimes(1);
    expect(container).toBeEmptyDOMElement();
  });
});
