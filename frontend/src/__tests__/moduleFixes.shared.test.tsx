import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { validateStaffPassword } from '../utils/passwordPolicy';
import { useEnsureSelection } from '../hooks/useEnsureSelection';
import { DoctorSlotSelect } from '../components/common/DoctorSlotSelect';
import { ConfirmDialog } from '../components/common/ConfirmDialog';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, fallback?: string) => fallback ?? key }) }));

afterEach(cleanup);

describe('validateStaffPassword (mirrors backend IsStrongPassword)', () => {
  it('accepts a password the API accepts', () => {
    expect(validateStaffPassword('Str0ng!Passw0rd')).toBeNull();
  });

  it('rejects what the API rejects', () => {
    expect(validateStaffPassword('Sh0rt!pass')).toMatch(/12 characters/); // 10 chars: the old 8-char check let this through
    expect(validateStaffPassword('alllowercase1!x')).toMatch(/uppercase/);
    expect(validateStaffPassword('NoDigitsHere!!x')).toMatch(/number/);
    expect(validateStaffPassword('NoSymbols12345x')).toMatch(/special/);
    expect(validateStaffPassword(' Str0ng!Passw0rd')).toMatch(/whitespace/);
    expect(validateStaffPassword(`Aa1!${'x'.repeat(130)}`)).toMatch(/128/);
  });
});

function SelectionProbe({ items }: { items: Array<{ id: string }> }) {
  const [selected, setSelected] = useState('');
  useEnsureSelection(selected, setSelected, items, (item) => item.id);
  return (
    <div>
      <span data-testid="selected">{selected || '(none)'}</span>
      <button onClick={() => setSelected('b')}>pick b</button>
    </div>
  );
}

describe('useEnsureSelection', () => {
  it('selects the first item once a list that was empty at first render loads', () => {
    const { rerender } = render(<SelectionProbe items={[]} />);
    expect(screen.getByTestId('selected').textContent).toBe('(none)');
    rerender(<SelectionProbe items={[{ id: 'a' }, { id: 'b' }]} />);
    expect(screen.getByTestId('selected').textContent).toBe('a');
  });

  it("keeps the user's valid choice and replaces one that disappeared", () => {
    const { rerender } = render(<SelectionProbe items={[{ id: 'a' }, { id: 'b' }]} />);
    fireEvent.click(screen.getByText('pick b'));
    rerender(<SelectionProbe items={[{ id: 'b' }, { id: 'a' }]} />);
    expect(screen.getByTestId('selected').textContent).toBe('b');
    rerender(<SelectionProbe items={[{ id: 'c' }]} />);
    expect(screen.getByTestId('selected').textContent).toBe('c');
  });
});

describe('DoctorSlotSelect', () => {
  const slot = (time: string, extra: Record<string, boolean> = {}) => ({ time, startTime: time, endTime: time, isBooked: false, ...extra });

  it('lists the real slots and disables booked and past ones', () => {
    render(
      <DoctorSlotSelect
        value="10:00 AM"
        onChange={() => {}}
        availability={{
          slots: [slot('09:00 AM', { isPast: true }), slot('10:00 AM'), slot('10:30 AM', { isBooked: true })],
          loading: false,
          message: null,
        }}
      />,
    );
    const options = screen.getAllByRole('option') as HTMLOptionElement[];
    const byText = (text: string) => options.find((o) => o.textContent?.startsWith(text))!;
    expect(byText('09:00 AM').disabled).toBe(true);
    expect(byText('10:00 AM').disabled).toBe(false);
    expect(byText('10:30 AM').disabled).toBe(true);
  });

  it('is disabled and explains why when nothing is bookable', () => {
    render(
      <DoctorSlotSelect
        value=""
        onChange={() => {}}
        availability={{ slots: [], loading: false, message: 'Doctor is on leave: Conference' }}
      />,
    );
    expect((screen.getByRole('combobox') as HTMLSelectElement).disabled).toBe(true);
    expect(screen.getByText('Doctor is on leave: Conference')).toBeTruthy();
  });
});

describe('ConfirmDialog isLoading', () => {
  it('disables both buttons and ignores confirm clicks while the action runs', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <ConfirmDialog
        isOpen
        title="Delete"
        message="Sure?"
        confirmText="Delete"
        onConfirm={onConfirm}
        onCancel={onCancel}
        isLoading
        loadingText="Deleting..."
      />,
    );
    const confirm = screen.getByText('Deleting...').closest('button')!;
    expect(confirm.disabled).toBe(true);
    fireEvent.click(confirm);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  });
});
