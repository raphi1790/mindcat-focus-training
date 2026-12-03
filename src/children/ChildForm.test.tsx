// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ChildForm from './ChildForm';

afterEach(cleanup);

describe('ChildForm (Issue #69)', () => {
  it('übermittelt beim Zurücksetzen auf „Keine Angabe" explizite undefined-Keys für sex & studyGroup', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <ChildForm
        initial={{
          displayName: 'Kleiner Fuchs',
          ageGroup: 6,
          sex: 'f',
          studyGroup: 'trained',
        }}
        submitLabel="Änderungen speichern"
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Geschlecht/i), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText(/Studiengruppe/i), { target: { value: '' } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' }));
    });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const payload = onSubmit.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(payload.displayName).toBe('Kleiner Fuchs');
    expect(payload.ageGroup).toBe(6);
    expect('sex' in payload).toBe(true);
    expect(payload.sex).toBeUndefined();
    expect('studyGroup' in payload).toBe(true);
    expect(payload.studyGroup).toBeUndefined();
  });
});
