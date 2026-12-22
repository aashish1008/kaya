import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import exercisesJson from '../../../data/exercises.json';
import { ExerciseAnimation } from './ExerciseAnimation';
import { HowTo } from './HowTo';

const setReducedMotion = (reduce: boolean) => {
  window.matchMedia = ((q: string) => ({
    matches: reduce && q.includes('reduce'),
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
};

describe('ExerciseAnimation', () => {
  it('plays by default and can be paused (then shows start and finish)', async () => {
    setReducedMotion(false);
    render(<ExerciseAnimation exerciseId="bb_bench_press" name="Barbell bench press" />);
    expect(
      screen.getByRole('img', { name: /Animation of Barbell bench press/ }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Pause animation' }));
    expect(
      screen.getByRole('img', { name: 'Barbell bench press: start position' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Barbell bench press: finish position' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play animation' })).toBeInTheDocument();
  });

  it('with Reduce Motion it never moves: start and finish side by side', () => {
    setReducedMotion(true);
    render(<ExerciseAnimation exerciseId="pec_deck" name="Pec-deck" />);
    expect(screen.getByRole('img', { name: 'Pec-deck: start position' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /animation/ })).toBeNull();
  });

  it('holds show one position', () => {
    setReducedMotion(true);
    render(<ExerciseAnimation exerciseId="plank" name="Plank" />);
    expect(screen.getByText('Position')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Plank: finish position' })).toBeNull();
  });
});

describe('HowTo', () => {
  it('shows set up, steps, breathing, mistakes and where to feel it', () => {
    const pec = exercisesJson.exercises.find((e) => e.id === 'pec_deck')!;
    render(<HowTo howto={pec.howto} />);
    for (const h of ['Set up', 'Do it', 'Breathing', 'Common mistakes', 'You should feel it in']) {
      expect(screen.getByRole('heading', { name: h })).toBeInTheDocument();
    }
    expect(screen.getByText(/wide hug/)).toBeInTheDocument();
  });
});
