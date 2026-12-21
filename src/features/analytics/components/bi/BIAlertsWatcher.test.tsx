import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';

const useOEEAlerts = vi.fn();
vi.mock('@/features/production', () => ({ useOEEAlerts: () => useOEEAlerts() }));

import { BIAlertsWatcher } from './BIAlertsWatcher';

describe('BIAlertsWatcher', () => {
  it('liga o monitor de OEE sem renderizar nada', () => {
    const { container } = render(<BIAlertsWatcher />);
    expect(useOEEAlerts).toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });
});
