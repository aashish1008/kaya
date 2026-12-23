import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DbProvider } from '../db/DbContext';
import { KayaDB } from '../db/db';
import { listDiagnostics } from '../db/repos/meta';
import { ErrorBoundary } from './ErrorBoundary';

let db: KayaDB;
beforeEach(async () => {
  db = new KayaDB(`eb-${crypto.randomUUID()}`);
  await db.open();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(async () => {
  vi.restoreAllMocks();
  await db.delete();
});

let broken = true;
function Flaky() {
  if (broken) throw new Error('boom');
  return <p>Working again</p>;
}

describe('ErrorBoundary (RELIABILITY §4)', () => {
  it('shows Try again and Export my data instead of a blank app, and logs the error', async () => {
    broken = true;
    render(
      <DbProvider db={db}>
        <p>Tab bar stays</p>
        <ErrorBoundary area="Food">
          <Flaky />
        </ErrorBoundary>
      </DbProvider>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong on Food');
    expect(screen.getByText('Tab bar stays')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export my data' })).toBeInTheDocument();
    await vi.waitFor(async () => {
      const [d] = await listDiagnostics(db);
      expect(d).toMatchObject({ message: 'boom', context: { area: 'Food' } });
    });

    broken = false;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Working again')).toBeInTheDocument();
  });

  it('a new screen (reset key) clears the error by itself', () => {
    broken = true;
    const { rerender } = render(
      <DbProvider db={db}>
        <ErrorBoundary area="Tab" resetKey="/food">
          <Flaky />
        </ErrorBoundary>
      </DbProvider>,
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    broken = false;
    rerender(
      <DbProvider db={db}>
        <ErrorBoundary area="Tab" resetKey="/plan">
          <Flaky />
        </ErrorBoundary>
      </DbProvider>,
    );
    expect(screen.getByText('Working again')).toBeInTheDocument();
  });
});
