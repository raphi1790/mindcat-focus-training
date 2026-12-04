import {
  addDoc,
  deleteField,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { z } from 'zod';
import { db } from '../../services/firebase';
import {
  childDocSchema,
  childInputSchema,
  type Child,
  type ChildInput,
} from '../schema';
import { childDoc, childrenCollection } from './paths';
import { stripUndefinedDeep } from './serialize';

/**
 * Kinder-Verwaltung (Teil 2 des Plans).
 * Jedes Dokument wird an der Firestore-Grenze zod-validiert; ein defektes
 * Dokument wirft statt stillschweigend falsche Daten zu liefern.
 */

const CLEARABLE_FIELDS = ['birthMonth', 'sex', 'studyGroup'] as const;
type ClearableField = (typeof CLEARABLE_FIELDS)[number];

/** Update-Payload: optionale Felder können per `null` oder `undefined` explizit gelöscht werden. */
export type ChildUpdateInput = Omit<Partial<ChildInput>, ClearableField> & {
  birthMonth?: ChildInput['birthMonth'] | null;
  sex?: ChildInput['sex'] | null;
  studyGroup?: ChildInput['studyGroup'] | null;
};

export async function createChild(uid: string, input: ChildInput): Promise<string> {
  const payload = stripUndefinedDeep(childInputSchema.parse(input));
  const ref = await addDoc(childrenCollection(db, uid), {
    ...payload,
    createdAt: serverTimestamp(),
    archived: false,
  });
  return ref.id;
}

export async function listChildren(
  uid: string,
  { includeArchived = false }: { includeArchived?: boolean } = {},
): Promise<Child[]> {
  const snapshot = await getDocs(query(childrenCollection(db, uid), orderBy('createdAt', 'asc')));
  const children = snapshot.docs.map((d) => ({ id: d.id, ...childDocSchema.parse(d.data()) }));
  return includeArchived ? children : children.filter((c) => !c.archived);
}

export async function updateChild(
  uid: string,
  childId: string,
  input: ChildUpdateInput,
): Promise<void> {
  const fieldsToDelete: ClearableField[] = [];
  const toValidate: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(input)) {
    const isClearable = (CLEARABLE_FIELDS as readonly string[]).includes(key);
    if (isClearable && (value === null || value === undefined)) {
      fieldsToDelete.push(key as ClearableField);
    } else if (value !== undefined) {
      toValidate[key] = value;
    }
  }

  const parsed = stripUndefinedDeep(childInputSchema.partial().parse(toValidate));
  const payload: Record<string, unknown> = { ...parsed };
  for (const field of fieldsToDelete) {
    payload[field] = deleteField();
  }

  if (Object.keys(payload).length === 0) return;
  await updateDoc(childDoc(db, uid, childId), payload);
}

export async function setChildArchived(
  uid: string,
  childId: string,
  archived: boolean,
): Promise<void> {
  const validArchived = z.boolean().parse(archived);
  await updateDoc(childDoc(db, uid, childId), { archived: validArchived });
}
