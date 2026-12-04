import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockAddDoc, mockUpdateDoc, mockGetDocs, mockServerTimestamp, mockDeleteField } = vi.hoisted(
  () => ({
    mockAddDoc: vi.fn(),
    mockUpdateDoc: vi.fn(),
    mockGetDocs: vi.fn(),
    mockServerTimestamp: vi.fn(() => 'SERVER_TIMESTAMP'),
    mockDeleteField: vi.fn(() => 'DELETE_FIELD'),
  }),
);

vi.mock('firebase/firestore', () => ({
  addDoc: (...args: unknown[]) => mockAddDoc(...args),
  updateDoc: (...args: unknown[]) => mockUpdateDoc(...args),
  getDocs: (...args: unknown[]) => mockGetDocs(...args),
  serverTimestamp: () => mockServerTimestamp(),
  deleteField: () => mockDeleteField(),
  collection: vi.fn((_db, ...parts) => ({ path: parts.join('/') })),
  doc: vi.fn((_db, ...parts) => ({ path: parts.join('/') })),
  query: vi.fn((c) => c),
  orderBy: vi.fn(),
}));

vi.mock('../../services/firebase', () => ({
  db: {},
}));

import { setChildArchived, updateChild } from './childrenRepo';

describe('childrenRepo (Issue #69)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('updateChild', () => {
    it('löscht optionale Felder (sex, studyGroup, birthMonth) bei null/undefined via deleteField()', async () => {
      await updateChild('u1', 'c1', {
        displayName: 'Kleiner Fuchs',
        ageGroup: 6,
        sex: undefined,
        studyGroup: null,
        birthMonth: null,
      });

      expect(mockUpdateDoc).toHaveBeenCalledWith(
        expect.objectContaining({ path: 'users/u1/children/c1' }),
        {
          displayName: 'Kleiner Fuchs',
          ageGroup: 6,
          sex: 'DELETE_FIELD',
          studyGroup: 'DELETE_FIELD',
          birthMonth: 'DELETE_FIELD',
        },
      );
    });

    it('lässt nicht übergebene optionale Felder bei Teil-Update unangetastet', async () => {
      await updateChild('u1', 'c1', { displayName: 'Neuer Name' });

      expect(mockUpdateDoc).toHaveBeenCalledWith(
        expect.objectContaining({ path: 'users/u1/children/c1' }),
        { displayName: 'Neuer Name' },
      );
      expect(mockDeleteField).not.toHaveBeenCalled();
    });

    it('lehnt ungültige Werte weiterhin per Zod ab', async () => {
      await expect(
        updateChild('u1', 'c1', { sex: 'invalid' as never }),
      ).rejects.toThrow();
      expect(mockUpdateDoc).not.toHaveBeenCalled();
    });
  });

  describe('setChildArchived', () => {
    it('validiert archived strikt mit z.boolean().parse()', async () => {
      await setChildArchived('u1', 'c1', true);
      expect(mockUpdateDoc).toHaveBeenCalledWith(
        expect.objectContaining({ path: 'users/u1/children/c1' }),
        { archived: true },
      );

      await expect(setChildArchived('u1', 'c1', 'yes' as unknown as boolean)).rejects.toThrow();
      expect(mockUpdateDoc).toHaveBeenCalledTimes(1);
    });
  });
});
