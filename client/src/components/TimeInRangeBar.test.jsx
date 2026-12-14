import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import TimeInRangeBar from './TimeInRangeBar.jsx';

const summary = {
  count: 10,
  timeInRange: {
    target: { min: 70, max: 180 },
    counts: { veryLow: 0, low: 1, inRange: 7, high: 2, veryHigh: 0 },
    percent: { veryLow: 0, low: 10, inRange: 70, high: 20, veryHigh: 0 },
  },
};

describe('TimeInRangeBar', () => {
  test('shows the bucket percentages', () => {
    render(<TimeInRangeBar summary={summary} target={{ min: 70, max: 180 }} unit="mgdl" />);
    expect(screen.getByRole('img', { name: /time in range 70%/i })).toBeInTheDocument();
    expect(screen.getByTitle('In range: 70%')).toBeInTheDocument();
    expect(screen.getByTitle('Low: 10%')).toBeInTheDocument();
    expect(screen.getByTitle('High: 20%')).toBeInTheDocument();
  });

  test('shows an empty hint without data', () => {
    render(<TimeInRangeBar summary={{ count: 0 }} unit="mgdl" />);
    expect(screen.getByText(/add readings/i)).toBeInTheDocument();
  });
});
