import { useCallback, useEffect, useMemo, useState } from 'react';
import { getChildProgress } from '../data/firestore';
import type { ChildProgress } from '../data/progress';
import type { StudyGroup } from '../data/schema';

/** Fortschritt je Kind (Baseline/Trainingstag/Post) für eine Liste von IDs laden. */
export function useChildrenProgress(
  uid: string | null,
  childIds: readonly string[],
  studyGroups?: Readonly<Record<string, StudyGroup | undefined>>,
): { progress: Record<string, ChildProgress>; loading: boolean; refresh: () => void } {
  const [progress, setProgress] = useState<Record<string, ChildProgress>>({});
  const [loading, setLoading] = useState(false);
  // Manuelles Neuladen, z. B. nachdem ein Assessment gespeichert wurde.
  const [reloadCount, setReloadCount] = useState(0);
  const refresh = useCallback(() => setReloadCount((c) => c + 1), []);
  // Stabiler Dependency-Key statt der Array-/Objekt-Referenz (die sich bei jedem
  // Render neu bilden kann, auch wenn der Inhalt gleich bleibt).
  const queryKey = useMemo(
    () => childIds.map((id) => `${id}:${studyGroups?.[id] ?? ''}`).join(','),
    [childIds, studyGroups],
  );

  useEffect(() => {
    const items = queryKey.length > 0
      ? queryKey.split(',').map((entry) => {
          const [id = '', group = ''] = entry.split(':');
          const studyGroup: StudyGroup | undefined =
            group === 'trained' || group === 'control' ? group : undefined;
          return { id, studyGroup };
        })
      : [];
    let cancelled = false;

    // Datenabruf bei uid-/IDs-Wechsel — sanktionierter Effect-Use-Case
    // ("Fetching data", React-Doku). Die synchronen setState-Aufrufe direkt
    // im Effekt-Körper setzen Lade-/Leerzustand, bevor der eigentliche Abruf
    // (im .then()-Callback, s. u.) das Ergebnis liefert.
    if (!uid || items.length === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setProgress({});
      return;
    }

    setLoading(true);
    Promise.all(
      items.map(
        async ({ id, studyGroup }) =>
          [id, await getChildProgress(uid, id, { studyGroup })] as const,
      ),
    )
      .then((entries) => {
        if (cancelled) return;
        setProgress(Object.fromEntries(entries));
      })
      .catch(() => {
        // Fortschritt ist eine Zusatzinfo im Auswahl-Screen — ein Fehler
        // beim Laden darf die Kinder-Auswahl selbst nicht blockieren.
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [uid, queryKey, reloadCount]);

  return { progress, loading, refresh };
}
