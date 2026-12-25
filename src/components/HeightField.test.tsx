import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { DbProvider } from '../db/DbContext';
import { KayaDB } from '../db/db';
import { getUnits } from '../db/repos/plan';
import { HeightField } from './HeightField';

let db: KayaDB;
beforeEach(async () => {
  db = new KayaDB(`height-${crypto.randomUUID()}`);
  await db.open();
});
afterEach(async () => {
  await db.delete();
});

function Harness({ start = null }: { start?: number | null }) {
  const [cm, setCm] = useState<number | null>(start);
  return (
    <DbProvider db={db}>
      <HeightField value={cm} onChange={setCm} />
      <output data-testid="cm">{String(cm)}</output>
    </DbProvider>
  );
}

describe('height in cm, feet + inches or inches', () => {
  it('starts in cm', async () => {
    const u = userEvent.setup();
    render(<Harness />);
    await u.type(await screen.findByRole('textbox', { name: 'Height, cm' }), '175');
    expect(screen.getByTestId('cm')).toHaveTextContent('175');
  });

  it('switches to feet and inches: 5 ft 9 in is saved as 175.3 cm, and the choice is kept', async () => {
    const u = userEvent.setup();
    render(<Harness />);
    await u.click(
      await screen.findByRole('button', { name: 'Units: centimetres. Switch to feet and inches' }),
    );
    await u.type(await screen.findByRole('textbox', { name: 'Height, feet' }), '5');
    await u.type(screen.getByRole('textbox', { name: 'Height, inches' }), '9');
    expect(screen.getByTestId('cm')).toHaveTextContent('175.3');
    expect((await getUnits(db)).height).toBe('ft');
  });

  it('a height already entered shows in feet and inches after switching', async () => {
    const u = userEvent.setup();
    render(<Harness start={160} />);
    await u.click(
      await screen.findByRole('button', { name: 'Units: centimetres. Switch to feet and inches' }),
    );
    expect(await screen.findByRole('textbox', { name: 'Height, feet' })).toHaveValue('5');
    expect(screen.getByRole('textbox', { name: 'Height, inches' })).toHaveValue('3');
  });

  it('then inches, then back to cm', async () => {
    const u = userEvent.setup();
    render(<Harness start={175.3} />);
    await u.click(await screen.findByRole('button', { name: /Switch to feet and inches/ }));
    await u.click(await screen.findByRole('button', { name: /Switch to inches/ }));
    expect(await screen.findByRole('textbox', { name: 'Height, in' })).toHaveValue('69.0');
    await u.click(screen.getByRole('button', { name: /Switch to centimetres/ }));
    expect(await screen.findByRole('textbox', { name: 'Height, cm' })).toHaveValue('175');
  });

  it('5 ft 14 in is refused with a message instead of saving 190.5 cm', async () => {
    const u = userEvent.setup();
    render(<Harness />);
    await u.click(await screen.findByRole('button', { name: /Switch to feet and inches/ }));
    await u.type(await screen.findByRole('textbox', { name: 'Height, feet' }), '5');
    await u.type(screen.getByRole('textbox', { name: 'Height, inches' }), '14');
    expect(screen.getByText('Inches go from 0 to 11.5.')).toBeInTheDocument();
    expect(screen.getByTestId('cm')).toHaveTextContent('null');
  });
});
