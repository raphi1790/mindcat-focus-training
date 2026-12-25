// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from 'firebase/auth';

const mockSignInWithEmailAndPassword = vi.fn();
const mockSignInWithPopup = vi.fn();
const mockSignOut = vi.fn();
const mockOnAuthStateChanged = vi.fn();

vi.mock('../services/firebase', () => ({
  auth: { name: 'mock-auth' },
  googleProvider: { providerId: 'google.com' },
  signInWithEmailAndPassword: (...args: unknown[]) => mockSignInWithEmailAndPassword(...args),
  signInWithPopup: (...args: unknown[]) => mockSignInWithPopup(...args),
  signOut: (...args: unknown[]) => mockSignOut(...args),
  onAuthStateChanged: (_auth: unknown, cb: (user: User | null) => void) =>
    mockOnAuthStateChanged(_auth, cb),
}));

import Login, { formatAuthError } from './Login';
import { AuthProvider, useAuth } from '../contexts/AuthContext';

describe('formatAuthError', () => {
  it('liefert identische Meldung für invalid-credential, user-not-found und wrong-password (keine Enumeration)', () => {
    const invalidCred = formatAuthError({ code: 'auth/invalid-credential' });
    const notFound = formatAuthError({ code: 'auth/user-not-found' });
    const wrongPw = formatAuthError({ code: 'auth/wrong-password' });
    const invalidLogin = formatAuthError({ code: 'auth/invalid-login-credentials' });

    expect(invalidCred).toBe(notFound);
    expect(invalidCred).toBe(wrongPw);
    expect(invalidCred).toBe(invalidLogin);
    expect(invalidCred).not.toContain('auth/');
    expect(invalidCred).not.toContain('Firebase');
  });

  it('übersetzt Rate-Limit, Popup-Abbruch und Netzwerkfehler verständlich auf Deutsch', () => {
    expect(formatAuthError({ code: 'auth/too-many-requests' })).toMatch(/Zu viele Anmeldeversuche/);
    expect(formatAuthError({ code: 'auth/popup-closed-by-user' })).toMatch(/abgebrochen/);
    expect(formatAuthError({ code: 'auth/network-request-failed' })).toMatch(/Internetverbindung/);
    expect(formatAuthError({ code: 'auth/popup-blocked' })).toMatch(/Pop-ups/);
  });

  it('fällt bei unbekannten Fehlern sicher auf eine neutrale deutsche Meldung zurück', () => {
    const fallback = formatAuthError(new Error('Firebase: Error (auth/internal-error).'));
    expect(fallback).toBe('Anmeldung fehlgeschlagen. Bitte versuche es erneut.');
    expect(fallback).not.toContain('Firebase');
    expect(formatAuthError(null)).toBe(fallback);
    expect(formatAuthError('raw string')).toBe(fallback);
  });
});

describe('Login & AuthContext', () => {
  beforeEach(() => {
    mockSignInWithEmailAndPassword.mockReset();
    mockSignInWithPopup.mockReset();
    mockSignOut.mockReset();
    mockOnAuthStateChanged.mockImplementation((_auth: unknown, cb: (user: User | null) => void) => {
      cb(null);
      return () => {};
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('sendet E-Mail und Passwort beim Absenden des Formulars über AuthProvider', async () => {
    mockSignInWithEmailAndPassword.mockResolvedValueOnce({});
    render(
      <AuthProvider>
        <Login />
      </AuthProvider>,
    );

    fireEvent.change(screen.getByLabelText('E-Mail'), {
      target: { value: 'betreuer@studie.de' },
    });
    fireEvent.change(screen.getByLabelText('Passwort'), {
      target: { value: 'Geheim123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Mit E-Mail Anmelden/i }));

    await waitFor(() => {
      expect(mockSignInWithEmailAndPassword).toHaveBeenCalledWith(
        { name: 'mock-auth' },
        'betreuer@studie.de',
        'Geheim123!',
      );
    });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('zeigt lokalisierte Fehlermeldung ohne rohe Firebase-Codes bei fehlgeschlagenem E-Mail-Login', async () => {
    mockSignInWithEmailAndPassword.mockRejectedValueOnce(
      Object.assign(new Error('Firebase: Error (auth/user-not-found).'), {
        code: 'auth/user-not-found',
      }),
    );
    render(
      <AuthProvider>
        <Login />
      </AuthProvider>,
    );

    fireEvent.change(screen.getByLabelText('E-Mail'), {
      target: { value: 'unbekannt@studie.de' },
    });
    fireEvent.change(screen.getByLabelText('Passwort'), {
      target: { value: 'falsch' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Mit E-Mail Anmelden/i }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(
      'E-Mail oder Passwort ist ungültig. Bitte prüfe deine Eingaben.',
    );
    expect(alert.textContent).not.toContain('auth/user-not-found');
    expect(alert.textContent).not.toContain('Firebase');
  });

  it('zeigt lokalisierte Fehlermeldung bei abgebrochenem Google-Login', async () => {
    mockSignInWithPopup.mockRejectedValueOnce({ code: 'auth/popup-closed-by-user' });
    render(
      <AuthProvider>
        <Login />
      </AuthProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Mit Google Anmelden/i }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/abgebrochen/);
  });

  it('useAuth wirft außerhalb von <AuthProvider> einen klaren Fehler', () => {
    function BareConsumer() {
      useAuth();
      return null;
    }

    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<BareConsumer />)).toThrow(/AuthProvider/);
    consoleSpy.mockRestore();
  });

  it('zeigt Kurzbeschreibung vor dem Login, öffnet die Studien-Erklärseite und kehrt zur Anmeldung zurück', () => {
    render(
      <AuthProvider>
        <Login />
      </AuthProvider>,
    );

    expect(screen.getByText(/Spielerisches Aufmerksamkeitstraining für 4- und 6-Jährige/i)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /Über die Studie & das Training erfahren/i }));

    // Hero, 3 Aufmerksamkeitsnetzwerke, 5-Tage-Timeline, Quellen & Datenschutz
    expect(screen.getByRole('heading', { level: 1, name: /Spielerisches Aufmerksamkeitstraining/i })).toBeDefined();
    expect(screen.getByRole('heading', { level: 3, name: 'Alerting' })).toBeDefined();
    expect(screen.getByRole('heading', { level: 3, name: 'Kohorte 4-Jährige' })).toBeDefined();
    expect(screen.getByRole('heading', { level: 3, name: 'Wissenschaftliche Quellen' })).toBeDefined();
    expect(screen.getByRole('img', { name: /Alerting-Netzwerk/i })).toBeDefined();
    expect(screen.getByRole('img', { name: /Orienting-Netzwerk/i })).toBeDefined();
    expect(screen.getByRole('img', { name: /Exekutive Aufmerksamkeit/i })).toBeDefined();
    expect(screen.getByRole('img', { name: /5-Tage-Studienablauf/i })).toBeDefined();
    expect(screen.getByRole('img', { name: /Normative Referenzbereiche nach Rueda/i })).toBeDefined();
    expect(screen.getByText(/14931–14936/)).toBeDefined();
    expect(screen.getByText(/1029–1040/)).toBeDefined();
    expect(screen.getByText(/Datenschutz bei Kinderdaten/i)).toBeDefined();

    // Zurück zur Anmeldung (oberer Zurück-Button)
    fireEvent.click(screen.getByRole('button', { name: /^←?\s*Zurück zur Anmeldung$/i }));
    expect(screen.getByLabelText('E-Mail')).toBeDefined();

    // Erneut öffnen & über unteren „Jetzt starten"-CTA zurückkehren
    fireEvent.click(screen.getByRole('button', { name: /Über die Studie & das Training erfahren/i }));
    fireEvent.click(screen.getByRole('button', { name: /Jetzt starten \(Zurück zur Anmeldung\)/i }));
    expect(screen.getByLabelText('E-Mail')).toBeDefined();
  });
});
