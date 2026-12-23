import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StorageError } from './StorageError';

describe('storage failed to open (RELIABILITY §4)', () => {
  it('explains what to check and offers Try again', async () => {
    const retry = vi.fn();
    render(<StorageError onRetry={retry} />);
    expect(
      screen.getByRole('heading', { level: 1, name: "Kaya can't open its storage" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Private Browsing/)).toBeInTheDocument();
    expect(screen.getByText(/backup/)).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();
  });
});
