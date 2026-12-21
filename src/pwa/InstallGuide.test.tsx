import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { InstallGuide } from './InstallGuide';

function setStandalone(value: boolean) {
  Object.defineProperty(window.navigator, 'standalone', { value, configurable: true });
  window.matchMedia = ((q: string) => ({
    matches: value && q.includes('standalone'),
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
}

describe('InstallGuide', () => {
  it('shows in a browser tab and stays closed once dismissed', async () => {
    setStandalone(false);
    const { unmount } = render(<InstallGuide />);
    expect(screen.getByRole('dialog', { name: 'Install Kaya on your iPhone' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Got it' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    unmount();

    render(<InstallGuide />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is hidden when installed', () => {
    setStandalone(true);
    render(<InstallGuide />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
