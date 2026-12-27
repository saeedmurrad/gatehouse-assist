import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { elapsed } from '../../core/text';
import { Gatehouse } from '../../core/gatehouse';
import { Store } from '../store';
import { FORMAT } from '../ui/format';
import { Icon } from '../ui/icon';

@Component({
  imports: [FormsModule, Icon, FORMAT],
  template: `
    <div class="stack">
      <header class="pagehead"><div><h1>Emergency</h1><p>Stops vehicles entering, lets them leave, and keeps a factual log. Your official site procedure always comes first.</p></div></header>
      @if (error()) { <p class="note stop" role="alert">{{ error() }}</p> }
      @if (active(); as i) {
        <section class="state on">
          <app-icon name="siren" [size]="34" />
          <div><h2>{{ i.stoppedAt ? 'Alarm stopped. Entry is still stopped.' : 'Emergency open. Entry is stopped.' }}</h2>
            <p>Started {{ i.startedAt | ukTime }}, {{ since(i.startedAt) }} ago. {{ i.stoppedAt ? 'Waiting for someone with authority to give the all clear.' : 'Vehicles may leave.' }}</p></div>
        </section>
        <div class="split">
          <div class="stack">
            <section class="panel stack">
              <h2>Record what happens</h2>
              <div class="chips">@for (q of quick; track q) { <button type="button" class="chip" (click)="run(note(q), 'Noted')">{{ q }}</button> }</div>
              <div class="row"><input aria-label="Note" placeholder="Or write a note" style="flex: 1 1 240px" [ngModel]="text()" (ngModelChange)="text.set($event)" (keydown.enter)="addNote()" /><button type="button" class="btn" (click)="addNote()">Add note</button></div>
            </section>
            <section class="panel stack">
              <h2>{{ i.stoppedAt ? 'All clear' : 'When the alarm stops' }}</h2>
              @if (!i.stoppedAt) {
                <p class="muted">Recording the stop does not reopen the gate. An alarm going quiet is not an all clear.</p>
                <div><button type="button" class="btn" (click)="run(stop, 'Stop time recorded')">The alarm has stopped</button></div>
              } @else {
                <p class="muted">Only record this when someone with authority has told you. People walking back in is not an all clear.</p>
                <div class="row"><input aria-label="Who gave the all clear" placeholder="Who gave the all clear" style="flex: 1 1 240px" [ngModel]="by()" (ngModelChange)="by.set($event)" /><button type="button" class="btn primary" (click)="run(clear, 'All clear recorded. Entry is open')">Record all clear</button></div>
              }
            </section>
            <section class="panel flush">
              <div class="phead" style="padding-bottom: 14px"><h2>Vehicles on site</h2><span class="muted small">{{ onSite().length }}</span></div>
              <div class="tablewrap"><table class="cards"><tbody>
                @for (v of onSite(); track v.id) {
                  <tr><td data-label="Vehicle"><div><span class="plate">{{ v.registration }}</span><span class="sub">{{ v.company }}</span></div></td>
                    <td data-label="Sent to">{{ v.activities[0].reportingPoint || 'Not confirmed' }}</td>
                    <td data-label=""><button type="button" class="btn sm" (click)="run(exit(v.id, v.rowVersion), v.registration + ' let out')">Let out now</button></td></tr>
                } @empty { <tr><td class="empty">No vehicles are on site.</td></tr> }
              </tbody></table></div>
            </section>
          </div>
          <section class="panel stack"><div class="row between"><h2>Daily Occurrence Book entry</h2><button type="button" class="btn quiet sm" (click)="store.copy(log(i))"><app-icon name="copy" [size]="15" />Copy</button></div>
            <pre>{{ log(i) }}</pre><p class="muted small">Copy this into the DOB. Only what was entered appears here. Nothing is filled in for you.</p></section>
        </div>
      } @else {
        <section class="state">
          <app-icon name="siren" [size]="34" />
          <div><h2>No emergency is open</h2><p>Start one when an alarm sounds or you are told to stop traffic.</p></div>
          <button type="button" class="btn alarm lg" (click)="start()">Start emergency</button>
        </section>
        <div class="cols">
          <section class="panel stack tight"><h2>What starting does</h2>
            <ul class="plain"><li>Shows a red bar on every screen.</li><li>Stops any vehicle being confirmed in.</li><li>Lets you release vehicles without checking paperwork.</li><li>Keeps a timed log you can copy into the occurrence book.</li></ul></section>
          <section class="panel stack tight"><h2>What it never does</h2>
            <ul class="plain"><li>It does not sound or silence an alarm.</li><li>It does not call anyone or operate the gate.</li><li>It never gives the all clear. A named person does.</li></ul></section>
        </div>
      }
      @if (past().length) {
        <section class="panel"><div class="phead"><h2>Earlier emergencies</h2></div>
          @for (p of past(); track p.id) { <details><summary>{{ p.startedAt | ukDate }}, {{ p.startedAt | ukTime }} to {{ p.clearedAt | ukTime }}, cleared by {{ p.clearedBy }}</summary><pre>{{ log(p) }}</pre></details> }
        </section>
      }
    </div>
  `,
  styles: `
    .state { display: flex; flex-wrap: wrap; gap: 16px 20px; align-items: center; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 22px 24px; }
    .state > div { flex: 1 1 280px; } .state h2 { font-size: 22px; } .state p { color: var(--muted); margin-top: 4px; }
    .state.on { background: var(--alarm); border-color: var(--alarm); color: #fff; } .state.on h2 { color: #fff; } .state.on p { color: #ffe3e0; }
    pre { margin: 0; white-space: pre-wrap; font: 14px/1.6 ui-monospace, Menlo, monospace; background: var(--sunken); border: 1px solid var(--line); border-radius: 9px; padding: 14px; }
    .plain { margin: 0; padding-left: 20px; display: grid; gap: 4px; }
  `,
})
export class Emergency {
  protected readonly store = inject(Store);
  protected readonly text = signal('');
  protected readonly by = signal('');
  protected readonly error = signal('');
  protected readonly quick = ['Called Facilities for advice', 'No answer from Facilities', 'Told: still checking', 'Told: false alarm'];
  protected readonly active = computed(() => this.store.records().activeIncident());
  protected readonly past = computed(() => this.store.records().incidents().filter((i) => i.clearedAt));
  protected readonly onSite = computed(() => this.store.records().openVisits().filter((v) => v.status === 'ON_SITE'));

  protected readonly stop = (c: Gatehouse) => c.stopIncident();
  protected readonly clear = (c: Gatehouse) => c.clearIncident(this.by());
  protected note = (text: string) => (c: Gatehouse) => c.noteIncident(text);
  protected exit = (id: string, version: number) => (c: Gatehouse) => c.emergencyExit(id, version);
  protected log = (i: Parameters<Gatehouse['incidentLog']>[0]) => this.store.records().incidentLog(i);
  protected since = (at: string) => elapsed(at, this.store.clock() > at ? this.store.clock() : at);

  protected run(work: (c: Gatehouse) => unknown, done: string) {
    const r = this.store.run(work);
    this.error.set(r.ok ? '' : r.error);
    if (r.ok) this.store.say(done);
    return r.ok;
  }
  protected start() {
    if (confirm('Start an emergency? No vehicle can be confirmed in until someone gives the all clear.')) this.run((c) => c.startIncident(), 'Emergency started');
  }
  protected addNote() {
    if (this.run(this.note(this.text()), 'Noted')) this.text.set('');
  }
}
