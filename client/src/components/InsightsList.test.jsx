import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import InsightsList from './InsightsList.jsx';

describe('InsightsList', () => {
  test('renders each insight with its tone', () => {
    render(
      <InsightsList
        insights={[
          { id: 'low', tone: 'warn', title: 'Low readings', detail: 'Keep carbs nearby.' },
        ]}
      />
    );
    expect(screen.getByText('Low readings')).toBeInTheDocument();
    expect(screen.getByText('Keep carbs nearby.')).toBeInTheDocument();
    expect(screen.getByText('Low readings').closest('li')).toHaveClass('insight', 'warn');
  });

  test('shows an empty state', () => {
    render(<InsightsList insights={[]} />);
    expect(screen.getByText(/no insights yet/i)).toBeInTheDocument();
  });

  test('shows a loading state', () => {
    render(<InsightsList insights={null} />);
    expect(screen.getByText(/loading insights/i)).toBeInTheDocument();
  });
});
