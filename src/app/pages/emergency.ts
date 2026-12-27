import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Gatehouse } from '../../core/gatehouse';
import { whereIs } from '../../core/places';
import { VisitView } from '../../core/types';
import { Store } from '../store';
import { FORMAT } from '../ui/format';
import { Icon } from '../ui/icon';
import { Tips } from '../ui/tips';

@Component({
  imports: [FormsModule, Icon, Tips, FORMAT],
  template: `
    <div class="stack">
      @if (active(); as i) {
        <section class="hero on">
          <div class="lead-in"><p class="eyebrow"><span class="pulse"></span>{{ i.stoppedAt ? 'Alarm stopped, waiting for the all clear' : 'Emergency open' }}</p>
            <h1>Entry is stopped</h1><p>{{ i.stoppedAt ? 'Quiet is not all clear. The gate stays shut to arrivals until a named person says so.' : 'No vehicle may come in. Vehicles may leave.' }}</p></div>
          <div class="clock" role="timer" aria-label="Time since it started"><b>{{ running() }}</b><span>since {{ i.startedAt | ukTime }}</span></div>
        </section>
      } @else {
        <section class="hero">
          <div class="lead-in"><h1>Emergency</h1><p>Start this when an alarm sounds or you are told to stop traffic. Your official site procedure always comes first.</p>
            <p class="ready"><app-icon name="circle-check" [size]="17" />No emergency is open. Entry is allowed.</p></div>
          <button type="button" class="bigred" (click)="start()"><app-icon name="siren" [size]="34" /><span>Start emergency</span></button>
        </section>
      }
      @if (error()) { <p class="note stop" role="alert">{{ error() }}</p> }

      @if (active(); as i) {
        <ol class="track">
          <li class="done"><b>Started</b><span>{{ i.startedAt | ukTime }}, entry stopped</span></li>
          <li [class.done]="!!i.stoppedAt" [class.now]="!i.stoppedAt"><b>Alarm stopped</b><span>{{ i.stoppedAt ? (i.stoppedAt | ukTime) : 'Record it when it goes quiet' }}</span></li>
          <li [class.now]="!!i.stoppedAt"><b>All clear</b><span>From a named person</span></li>
        </ol>
        <div class="split">
          <div class="stack">
            <section class="panel stack next">
              <h2>{{ i.stoppedAt ? 'Record the all clear' : 'When the alarm stops' }}</h2>
              @if (!i.stoppedAt) {
                <p class="muted">Recording the stop does not open the gate to arrivals.</p>
                <div><button type="button" class="btn dark lg" (click)="run(stop, 'Stop time recorded')"><app-icon name="clock" />The alarm has stopped</button></div>
              } @else {
                <p class="muted">Only when someone with authority has told you. People walking back in is not an all clear.</p>
                <div class="row"><input aria-label="Who gave the all clear" placeholder="Who gave the all clear" style="flex: 1 1 240px" [ngModel]="by()" (ngModelChange)="by.set($event)" /><button type="button" class="btn primary lg" (click)="run(clear, 'All clear recorded. Entry is open')"><app-icon name="check" />Record all clear</button></div>
              }
            </section>
            <section class="panel stack">
              <h2>Record what happens</h2>
              <div class="quickn">@for (q of quick; track q[1]) { <button type="button" class="btn" (click)="run(note(q[1]), 'Noted')"><app-icon [name]="q[0]" [size]="17" />{{ q[1] }}</button> }</div>
              <div class="row"><input aria-label="Note" placeholder="Or write a note" style="flex: 1 1 240px" [ngModel]="text()" (ngModelChange)="text.set($event)" (keydown.enter)="addNote()" /><button type="button" class="btn" (click)="addNote()">Add note</button></div>
            </section>
            <section class="panel flush">
              <div class="phead" style="padding-bottom: 14px"><h2>Vehicles still on site</h2><span class="muted small">{{ onSite().length }}</span></div>
              <ul class="cars">@for (v of onSite(); track v.id) {
                <li><span class="plate">{{ v.registration }}</span><span class="grow"><b>{{ v.company }}</b><br /><span class="muted small">{{ where(v) || 'No bay confirmed' }}</span></span>
                  <button type="button" class="btn sm" (click)="run(exit(v.id, v.rowVersion), v.registration + ' let out')">Let out now</button></li>
              } @empty { <li class="muted">No vehicles are on site.</li> }</ul>
            </section>
          </div>
          <div class="stack">
            <app-tips at="EMERGENCY" [max]="4" />
            <section class="panel stack"><div class="row between"><h2>Daily Occurrence Book entry</h2><button type="button" class="btn quiet sm" (click)="store.copy(log(i))"><app-icon name="copy" [size]="15" />Copy</button></div>
              <pre>{{ log(i) }}</pre><p class="muted small">Copy this into the DOB. Only what was entered appears here. Nothing is filled in for you.</p></section>
          </div>
        </div>
      } @else {
        <section class="panel" aria-labelledby="order"><div class="phead"><h2 id="order">What to do, in order</h2></div>
          <ol class="order">@for (s of steps; track s[0]) { <li><span class="n">{{ $index + 1 }}</span><b>{{ s[0] }}</b><span class="muted">{{ s[1] }}</span></li> }</ol></section>
        <div class="cols">
          <section class="panel stack tight"><h2>What starting it does</h2>
            <ul class="lines yes">@for (l of does; track l) { <li><app-icon name="check" [size]="17" />{{ l }}</li> }</ul></section>
          <section class="panel stack tight"><h2>What it never does</h2>
            <ul class="lines no">@for (l of never; track l) { <li><app-icon name="x" [size]="17" />{{ l }}</li> }</ul></section>
          <app-tips at="EMERGENCY" [max]="4" />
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
    .hero { display: flex; flex-wrap: wrap; gap: 22px 40px; align-items: center; justify-content: space-between; background: var(--hero); color: var(--hero-text); border-radius: 22px; padding: 30px 32px;  }
    .hero h1 { color: #fff; font-size: 34px; } .lead-in { flex: 1 1 340px; max-width: 54ch; display: grid; gap: 8px; }
    .ready { display: flex; align-items: center; gap: 8px; color: #7ee0a4; font-weight: 600; margin-top: 6px; }
    .bigred { display: flex; align-items: center; gap: 16px; min-height: 96px; padding: 0 34px; border: 0; border-radius: 16px; font: inherit; font-size: 21px; font-weight: 700; color: #fff; cursor: pointer; background: linear-gradient(160deg, #f0463a, #b81c12); box-shadow: 0 0 0 6px #d92b2033, 0 14px 34px -12px #d92b20; }
    .bigred:hover { filter: brightness(1.08); }
    .hero.on { background: linear-gradient(135deg, #d92b20, #9c150d); color: #ffe3e0; } .hero.on h1 { font-size: 40px; }
    .eyebrow { display: flex; align-items: center; gap: 9px; font-weight: 650; color: #fff; } .pulse { width: 10px; height: 10px; border-radius: 50%; background: #fff; }
    .clock { display: grid; justify-items: end; } .clock b { font-size: 58px; line-height: 1; color: #fff; letter-spacing: -0.04em; font-variant-numeric: tabular-nums; }
    .track { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; } .track li { border-top: 5px solid var(--line-strong); padding-top: 9px; display: grid; color: var(--muted); font-size: 14px; } .track b { color: var(--text); font-size: 15px; }
    .track .done { border-color: var(--ok); } .track .now { border-color: var(--alarm); }
    .next { border-color: var(--red-line); }
    .quickn { display: flex; flex-wrap: wrap; gap: 8px; }
    .cars { list-style: none; margin: 0; padding: 0; } .cars li { display: flex; gap: 14px; align-items: center; padding: 11px 20px; border-top: 1px solid var(--line); } .grow { flex: 1; line-height: 1.35; }
    .order { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px; } .order li { display: grid; gap: 4px; align-content: start; }
    .n { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: var(--red-soft); color: var(--red); font-weight: 700; margin-bottom: 4px; }
    .lines { list-style: none; margin: 0; padding: 0; display: grid; gap: 9px; } .lines li { display: flex; gap: 10px; } .yes app-icon { color: var(--ok); } .no app-icon { color: var(--red); }
    pre { margin: 0; white-space: pre-wrap; font: 14px/1.6 ui-monospace, Menlo, monospace; background: var(--sunken); border: 1px solid var(--line); border-radius: 9px; padding: 14px; }
    @media (max-width: 560px) { .hero { padding: 22px 20px; } .bigred { width: 100%; justify-content: center; min-height: 84px; } .clock { justify-items: start; } .cars li { padding-inline: 16px; } }
    @media (prefers-reduced-motion: no-preference) { .pulse { animation: beat 1.4s infinite; } @keyframes beat { 50% { opacity: 0.25; } } }
  `,
})
export class Emergency {
  protected readonly store = inject(Store);
  protected readonly text = signal('');
  protected readonly by = signal('');
  protected readonly error = signal('');
  protected readonly quick = [['radio', 'Called Facilities for advice'], ['phone', 'No answer from Facilities'], ['clock', 'Told: still checking'], ['message-square', 'Told: false alarm']];
  protected readonly steps = [
    ['Start it here', 'If it is safe. The start time is recorded for you.'],
    ['Stop arrivals', 'Tell drivers there is no entry. Let anyone leaving go.'],
    ['Call Facilities', 'Ask for advice. If nobody answers, note it and try again.'],
    ['Record the stop', 'Quiet is not all clear. Entry stays shut.'],
    ['Get the all clear', 'From a named person. Then copy the log into the DOB.'],
  ];
  protected readonly does = ['Shows a red bar on every screen', 'Stops any vehicle being confirmed in', 'Lets you release vehicles without checking paperwork', 'Keeps a timed log for the occurrence book'];
  protected readonly never = ['Sound or silence an alarm', 'Call anyone or operate the gate', 'Give the all clear by itself'];
  private readonly now = signal(Date.now());
  protected readonly running = computed(() => {
    const s = Math.max(0, Math.floor((this.now() - Date.parse(this.active()?.startedAt ?? '')) / 1000)) || 0;
    const two = (n: number) => String(n).padStart(2, '0');
    return s < 3600 ? `${two(Math.floor(s / 60))}:${two(s % 60)}` : `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
  });

  constructor() {
    const tick = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(tick));
  }
  protected readonly active = computed(() => this.store.records().activeIncident());
  protected readonly past = computed(() => this.store.records().incidents().filter((i) => i.clearedAt));
  protected readonly onSite = computed(() => this.store.records().openVisits().filter((v) => v.status === 'ON_SITE'));

  protected readonly stop = (c: Gatehouse) => c.stopIncident();
  protected readonly clear = (c: Gatehouse) => c.clearIncident(this.by());
  protected note = (text: string) => (c: Gatehouse) => c.noteIncident(text);
  protected where = (v: VisitView) => whereIs(this.store.site, v)?.activity.reportingPoint ?? v.activities[0].reportingPoint;
  protected exit = (id: string, version: number) => (c: Gatehouse) => c.emergencyExit(id, version);
  protected log = (i: Parameters<Gatehouse['incidentLog']>[0]) => this.store.records().incidentLog(i);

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
