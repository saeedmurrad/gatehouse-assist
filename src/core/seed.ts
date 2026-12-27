import { emptyDraft, Gatehouse, Storage } from './gatehouse';
import { FIELD_NAMES, SiteContent, State } from './types';

/** Fills an empty store by running the dummy visits through the same steps an officer would. */
export function seed(content: SiteContent, storage: Storage, at: Date): void {
  let clock = at.getTime();
  let memory: State | null = null;
  // Build in memory and write once at the end, so a failed seed leaves nothing half done.
  const scratch: Storage = { read: () => memory, write: (s) => void (memory = s) };
  const officer = { id: 'seed', name: 'Demo Officer', role: 'OFFICER' as const };
  const app = new Gatehouse(content, scratch, () => officer, () => new Date(clock).toISOString());
  const setClock = (minutesAgo: number) => (clock = at.getTime() - minutesAgo * 60000);

  [...content.demo].sort((a, b) => b.minutesAgo - a.minutesAgo).forEach((d, i) => {
    setClock(d.minutesAgo);
    const trailer = d.activities[0].trailer ?? '';
    const drafts = d.activities.map((a) => {
      const draft = { ...emptyDraft(a.purpose, a.goods), trailer, ...a };
      const e = app.evaluate({ company: d.company, vehicle: d.vehicle, purpose: a.purpose, goods: a.goods, trailer });
      for (const f of FIELD_NAMES) if (!draft[f] && e.fields[f].kind === 'SUGGESTED') draft[f] = e.fields[f].value;
      return draft;
    });
    let v = app.createVisit({ requestId: `seed-${i}`, registration: d.registration, registrationChecked: true, vehicle: d.vehicle, company: d.company, drafts });
    if (d.entered) {
      setClock(d.minutesAgo - 3);
      v = app.confirmEntry(v.id, v.rowVersion);
    }
    if (d.departedMinutesAgo !== undefined) {
      setClock(d.departedMinutesAgo);
      app.checkout(v.id, v.rowVersion, true, v.activities.map((a) => ({ activityId: a.id, outcome: 'COMPLETED', stamp: 'SEEN', reason: '' })));
    }
  });
  storage.write(memory!);
}
