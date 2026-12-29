import { fireEvent, render, screen } from '@testing-library/react';
import { localDate as d } from '../domain/localDate';
import { TrendChart } from './TrendChart';

const line = [
  { date: d('2026-12-01'), value: 110 },
  { date: d('2026-12-08'), value: 109.2 },
  { date: d('2026-12-15'), value: 108.4 },
];

describe('TrendChart', () => {
  it('draws an area under the line and labels dates and values', () => {
    const { container } = render(
      <TrendChart label="Weight" line={line} unit="kg" decimals={1} goal={107} />,
    );
    expect(container.querySelector('.trend-chart__area')).not.toBeNull();
    expect(container.querySelector('.trend-chart__goal')).not.toBeNull(); // near: drawn
    expect(screen.getByText('01/12')).toBeInTheDocument();
    expect(screen.getByText('15/12')).toBeInTheDocument();
    expect(screen.getByText('110.0')).toBeInTheDocument(); // high
    expect(screen.getByText('107.0')).toBeInTheDocument(); // low (goal)
    expect(screen.getByText('Goal 107 kg')).toBeInTheDocument();
  });

  it('selects points by tap and with the arrow keys', () => {
    const picks: number[] = [];
    const { container, rerender } = render(
      <TrendChart
        label="Weight"
        line={line}
        unit="kg"
        decimals={1}
        selected={2}
        onSelect={(i) => picks.push(i)}
      />,
    );
    fireEvent.click(container.querySelectorAll('.trend-chart__marker')[0]!);
    const chart = screen.getByRole('group', { name: 'Weight' });
    fireEvent.keyDown(chart, { key: 'ArrowLeft' });
    rerender(
      <TrendChart
        label="Weight"
        line={line}
        unit="kg"
        decimals={1}
        selected={0}
        onSelect={(i) => picks.push(i)}
      />,
    );
    fireEvent.keyDown(chart, { key: 'ArrowRight' });
    expect(picks).toEqual([0, 1, 1]);
  });

  it('lists every point for screen readers', () => {
    render(
      <TrendChart
        label="Weight"
        line={line}
        unit="kg"
        decimals={1}
        describe={(i) => `Week ${i + 1}`}
      />,
    );
    const items = screen.getAllByRole('listitem');
    expect(items.map((li) => li.textContent)).toEqual(['Week 1', 'Week 2', 'Week 3']);
  });

  it('a goal far from the readings is not drawn, so the line stays readable', () => {
    const { container } = render(
      <TrendChart label="Weight" line={line} unit="kg" decimals={1} goal={90} />,
    );
    expect(container.querySelector('.trend-chart__goal')).toBeNull();
    expect(screen.queryByText(/Goal 90 kg/)).toBeNull(); // the screen names it instead
    expect(screen.getByText('108.4')).toBeInTheDocument(); // scale from the data
  });

  it('with daily dots, only the selected marker shows, so the dots stay grey', () => {
    const { container } = render(
      <TrendChart
        label="Weight"
        raw={line}
        line={line}
        points={line}
        unit="kg"
        decimals={1}
        selected={1}
      />,
    );
    const r = [...container.querySelectorAll('.trend-chart__marker')].map((c) =>
      c.getAttribute('r'),
    );
    expect(r).toEqual(['0', '6', '0']);
  });

  it('never draws more than 365 markers', () => {
    const many = Array.from({ length: 800 }, (_, i) => ({
      date: d(
        `2025-${String(1 + (Math.floor(i / 28) % 12)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`,
      ),
      value: 100 + (i % 7),
    }));
    const { container } = render(
      <TrendChart label="Weight" line={many} points={many} unit="kg" decimals={1} />,
    );
    expect(container.querySelectorAll('.trend-chart__marker').length).toBeLessThanOrEqual(365);
  });

  it('labels months on the axis when asked, and Home/End jump to the ends', () => {
    const picks: number[] = [];
    render(
      <TrendChart
        label="Weight"
        line={line}
        unit="kg"
        decimals={1}
        selected={1}
        onSelect={(i) => picks.push(i)}
        xLabel={(x) => `M${x.slice(5, 7)}`}
      />,
    );
    expect(screen.getAllByText('M12')).toHaveLength(2);
    const chart = screen.getByRole('group', { name: 'Weight' });
    expect(chart).not.toHaveAttribute('aria-describedby');
    fireEvent.keyDown(chart, { key: 'Home' });
    fireEvent.keyDown(chart, { key: 'End' });
    expect(picks).toEqual([0, 2]);
  });
});
