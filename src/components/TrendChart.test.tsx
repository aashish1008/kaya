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
      <TrendChart label="Weight" line={line} unit="kg" decimals={1} goal={100} />,
    );
    expect(container.querySelector('.trend-chart__area')).not.toBeNull();
    expect(screen.getByText('01/12')).toBeInTheDocument();
    expect(screen.getByText('15/12')).toBeInTheDocument();
    expect(screen.getByText('110.0')).toBeInTheDocument(); // high
    expect(screen.getByText('100.0')).toBeInTheDocument(); // low (goal)
    expect(screen.getByText('Goal 100 kg')).toBeInTheDocument();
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
});
