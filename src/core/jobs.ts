import { Activity, Purpose, VisitView } from './types';

export const isLive = (a: Activity) => a.status === 'AWAITING' || a.status === 'BOOKED';

/** The jobs a vehicle still has to do, in the order it does them. It is always emptied before it is loaded. */
export function jobsLeft(activities: Activity[]): Activity[] {
  return activities.filter((a) => isLive(a) && !a.doneAt).sort((a, b) => Number(b.purpose === 'DELIVERING') - Number(a.purpose === 'DELIVERING') || a.sequence - b.sequence);
}

/** Every open job in the order it is done, finished ones first. */
export function jobsInOrder(visit: VisitView): Activity[] {
  const done = visit.activities.filter((a) => isLive(a) && a.doneAt).sort((a, b) => a.doneAt!.localeCompare(b.doneAt!));
  return [...done, ...jobsLeft(visit.activities)];
}

/**
 * GO_IN: at the gate. WORKING: sent to the bay of its current job. SEND: its next job has a bay but it has not been sent there.
 * HOLD: its next job is not confirmed yet, so there is nowhere to send it. FINISHED: every job has been marked done.
 */
export type Stage = 'GO_IN' | 'WORKING' | 'SEND' | 'HOLD' | 'FINISHED';
export function stageOf(visit: VisitView): { stage: Stage; now?: Activity; next?: Activity } {
  const [now, next] = jobsLeft(visit.activities);
  if (!now) return { stage: 'FINISHED' };
  if (visit.status === 'AT_GATE') return { stage: 'GO_IN', now, next };
  return { stage: now.sentAt ? 'WORKING' : now.status === 'BOOKED' ? 'SEND' : 'HOLD', now, next };
}

export interface Stop {
  purpose: Purpose;
  /** The load in words, such as "Q boxes". */
  load: string;
  place: string;
}
/** What to tell a driver with two jobs. Before unloading they hear the first bay only, and are told to come back empty. */
export function driverWords(now: Stop, next?: Stop): string {
  const where = now.place || 'the bay I am confirming';
  if (now.purpose === 'COLLECTING') return `Go to ${where} for your collection. Get your paperwork stamped, then bring all your gate passes back to me.`;
  const first = `${next ? 'Deliver first. ' : ''}Go to ${where} and unload the ${load(now.load)}.`;
  return next ? `${first} Do not go for your ${next.purpose === 'COLLECTING' ? 'collection' : 'other delivery'} yet. Tell me when you are empty and I will send you on.` : `${first} Then bring your gate passes back to me.`;
}
const load = (name: string) => (/^standard load$/i.test(name) ? 'load' : loadInText(name));
/** A load's name inside a sentence: "fresh flowers", but still "Q boxes". */
export const loadInText = (name: string) => (/^[A-Z] /.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1));
