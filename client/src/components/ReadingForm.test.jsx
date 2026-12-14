import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import ReadingForm from './ReadingForm.jsx';
import { api } from '../api.js';

vi.mock('../api.js', () => ({ api: vi.fn() }));

function renderForm(props = {}) {
  return render(
    <ReadingForm date="2026-10-15" onSaved={() => {}} onCancelEdit={() => {}} {...props} />
  );
}

describe('ReadingForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('renders the four time slots', () => {
    renderForm();
    for (const label of ['Morning (fasting)', 'After breakfast', 'After lunch', 'After dinner']) {
      expect(screen.getByRole('option', { name: label })).toBeInTheDocument();
    }
  });

  test('submits a new reading and calls onSaved', async () => {
    const user = userEvent.setup();
    api.mockResolvedValue({ reading: { id: 1 } });
    const onSaved = vi.fn();
    renderForm({ onSaved });

    await user.selectOptions(screen.getByLabelText(/time slot/i), 'after_lunch');
    await user.type(screen.getByLabelText(/glucose value/i), '145');
    await user.click(screen.getByRole('button', { name: /add reading/i }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(api).toHaveBeenCalledWith('/readings', {
      method: 'POST',
      body: { date: '2026-10-15', slot: 'after_lunch', value: 145 },
    });
  });

  test('shows the server validation message when a rule fails', async () => {
    const user = userEvent.setup();
    api.mockRejectedValue(new Error('Value must be between 40 and 600 mg/dl.'));
    renderForm();

    await user.type(screen.getByLabelText(/glucose value/i), '30');
    await user.click(screen.getByRole('button', { name: /add reading/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Value must be between 40 and 600 mg/dl.'
    );
    expect(api).toHaveBeenCalledWith('/readings', {
      method: 'POST',
      body: { date: '2026-10-15', slot: 'morning', value: 30 },
    });
  });

  test('prefills the form in edit mode and saves with PUT', async () => {
    const user = userEvent.setup();
    api.mockResolvedValue({ reading: { id: 5 } });
    const onSaved = vi.fn();
    renderForm({
      editing: { id: 5, slot: 'after_dinner', value: 180, notes: 'Late meal' },
      onSaved,
    });

    expect(screen.getByLabelText(/time slot/i)).toHaveValue('after_dinner');
    expect(screen.getByLabelText(/glucose value/i)).toHaveValue(180);

    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(api).toHaveBeenCalledWith('/readings/5', {
      method: 'PUT',
      body: { date: '2026-10-15', slot: 'after_dinner', value: 180, notes: 'Late meal' },
    });
  });
});
