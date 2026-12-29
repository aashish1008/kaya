import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TrainingTimeField } from './TrainingTimeField';

describe('TrainingTimeField', () => {
  it('tapping the part of the day already chosen keeps a custom time', async () => {
    const u = userEvent.setup();
    const saved: string[] = [];
    render(<TrainingTimeField value="16:30" onChange={(t) => saved.push(t)} />);
    await u.click(screen.getByRole('radio', { name: 'Afternoon' }));
    await u.click(screen.getByRole('radio', { name: 'Evening' }));
    expect(saved).toEqual(['19:00']);
  });

  it('a cleared or half-typed time goes back to the saved one when you leave the field', () => {
    render(<TrainingTimeField value="19:00" onChange={() => {}} />);
    const input = screen.getByLabelText('Usual start time');
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);
    expect(input).toHaveValue('19:00');
    expect(input).toHaveAccessibleDescription('Kaya shows this as 19:00');
  });
});
