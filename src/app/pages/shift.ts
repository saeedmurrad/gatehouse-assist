import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { whereIs } from '../../core/places';
import { VisitView } from '../../core/types';
import { Store } from '../store';
import { FORMAT } from '../ui/format';
import { Icon } from '../ui/icon';
import { Instructions } from '../ui/instructions';
import { Tips } from '../ui/tips';

@Component({
  imports: [FormsModule, RouterLink, Icon, Instructions, Tips, FORMAT],
  template: `
    <div class="stack">
      <section class="hero">
        <div class="lead-in"><h1>Shift handover</h1><p>Everything the next officer needs, in one place. Add to it through the shift, then hand over at the end.</p></div>
        <dl>
          <div><dt>Vehicles still here</dt><dd>{{ open().length }}</dd></div>
          <div [class.hot]="stuck().length > 0"><dt>Awaiting direction</dt><dd>{{ stuck().length }}</dd></div>
          <div><dt>Bays in use</dt><dd>{{ baysUsed() }}</dd></div>
          <div><dt>Checks done</dt><dd>{{ done().length }}<i>/{{ store.site.handoverChecks.length }}</i></dd></div>
        </dl>
      </section>
      @if (error()) { <p class="note stop" role="alert">{{ error() }}</p> }
      <div class="split">
        <div class="stack">
          @if (received().length) {
            <section class="panel" aria-labelledby="received"><div class="phead"><h2 id="received">Left for you by the last shift</h2><span class="badge wait">{{ received().length }} to do</span></div>
              <app-instructions [items]="received()" /><p class="muted small after">Anything not marked done goes on to the next officer.</p></section>
          }
          <section class="panel stack" aria-labelledby="next">
            <div><h2 id="next">Instructions for the next officer</h2><p class="muted">They see these as soon as they log in, and each one stays on their Home screen until it is marked done.</p></div>
            @if (drafts().length) { <app-instructions [items]="drafts()" /> }
            <form class="add stack tight" (ngSubmit)="add()">
              <label class="field"><span>What should they do?</span><textarea name="text" rows="2" [ngModel]="text()" (ngModelChange)="text.set($event)" placeholder="For example: phone Dispatch at 20:30 about the late collection"></textarea></label>
              <div class="row">
                <select name="about" aria-label="Is it about a vehicle?" [ngModel]="about()" (ngModelChange)="about.set($event)"><option value="">Not about one vehicle</option>@for (v of open(); track v.id) { <option [value]="v.id">{{ v.registration }}, {{ v.company }}</option> }</select>
                <label class="check"><input type="checkbox" name="important" [ngModel]="important()" (ngModelChange)="important.set($event)" /><span>Important</span></label>
                <button class="btn dark"><app-icon name="plus" [size]="16" />Add instruction</button>
              </div>
            </form>
          </section>
          <section class="panel stack" aria-labelledby="checks">
            <div class="row between"><h2 id="checks">Before you go</h2><span class="muted small">{{ left() ? left() + ' left' : 'All done' }}</span></div>
            <div class="meter"><i [style.width.%]="(done().length / store.site.handoverChecks.length) * 100"></i></div>
            <div class="ticks">@for (c of store.site.handoverChecks; track c) {
              <label class="tickbox" [class.on]="done().includes(c)"><input type="checkbox" [ngModel]="done().includes(c)" (ngModelChange)="tick(c, $event)" /><span>{{ c }}</span></label>
            }</div>
            <label class="field"><span>Anything else worth knowing</span><textarea [ngModel]="notes()" (ngModelChange)="notes.set($event)"></textarea><small>General notes only. Use an instruction for anything that needs doing.</small></label>
          </section>
          <section class="panel finish">
            <label class="field"><span>Who is taking over</span><input [ngModel]="to()" (ngModelChange)="to.set($event)" autocomplete="off" /></label>
            <button type="button" class="btn primary lg" (click)="handOver()"><app-icon name="arrow-left-right" />Hand over</button>
            <p class="muted small">Passes on {{ open().length }} vehicles, {{ received().length + drafts().length }} {{ received().length + drafts().length === 1 ? 'instruction' : 'instructions' }}{{ left() ? ' and ' + left() + (left() === 1 ? ' check' : ' checks') + ' not done' : '' }}.</p>
          </section>
        </div>
        <div class="stack">
          <section class="panel"><div class="phead"><h2>Vehicles you are passing on</h2><a class="btn quiet sm" routerLink="/yard">Live bays</a></div>
            <div class="passing">@for (v of open(); track v.id) {
              <a [routerLink]="['/visit', v.id]"><span class="plate">{{ v.registration }}</span><span><b>{{ v.company }}</b><br /><span class="small" [class.late]="!!missing(v)" [class.muted]="!missing(v)">{{ missing(v) || (where(v) + ', here ' + store.records().elapsed(v)) }}</span></span></a>
            } @empty { <p class="muted">No vehicles are here.</p> }</div></section>
          <app-tips at="SHIFT" />
          <section class="panel"><div class="phead"><h2>Earlier handovers</h2></div>
            @for (h of past(); track h.id) {
              <div class="past stack tight">
                <p><b>{{ h.from }} to {{ h.to }}</b><br /><span class="muted small">{{ h.at | ukDate }}, {{ h.at | ukTime }}. {{ h.openVisits.length }} vehicles open</span></p>
                @if (h.notes) { <p>{{ h.notes }}</p> }
                @if (h.notDone.length) { <p class="note wait">Not done: {{ h.notDone.join(', ') }}</p> }
                @if (h.instructions.length) { <app-instructions [items]="store.records().instructionsIn(h.instructions)" [actions]="false" /> }
              </div>
            } @empty { <p class="muted">No handover has been recorded yet.</p> }
          </section>
        </div>
      </div>
    </div>
  `,
  styles: `
    .hero { display: flex; flex-wrap: wrap; gap: 20px 40px; align-items: center; justify-content: space-between; background: var(--hero); color: var(--hero-text); border-radius: 22px; padding: 26px 28px;  }
    .hero h1 { color: #fff; } .lead-in { flex: 1 1 320px; max-width: 46ch; } .lead-in p { margin-top: 6px; }
    .hero dl { display: flex; flex-wrap: wrap; gap: 14px 32px; margin: 0; } .hero dl div { display: flex; flex-direction: column-reverse; } .hero dt { font-size: 13px; }
    .hero dd { margin: 0; color: #fff; font-size: 34px; font-weight: 700; line-height: 1.1; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; } .hero dd i { font-style: normal; font-size: 18px; color: #a9c7b1; }
    .hero .hot dd { color: #ffc65c; }
    .after { margin-top: 12px; }
    .add { background: var(--sunken); border: 1px solid var(--line); border-radius: 11px; padding: 14px; } .add select { flex: 1 1 200px; width: auto; } .add textarea { min-height: 64px; }
    .meter { height: 8px; border-radius: 5px; background: var(--line); overflow: hidden; } .meter i { display: block; height: 100%; background: var(--ok); border-radius: 5px; transition: width 0.25s; }
    .ticks { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 8px; }
    .tickbox { display: flex; gap: 11px; padding: 11px 13px; border: 1px solid var(--line); border-radius: 10px; cursor: pointer; font-weight: 500; } .tickbox:hover { border-color: var(--text); }
    .tickbox.on { background: var(--ok-soft); border-color: var(--ok-line); color: var(--ok); }
    .finish { display: grid; grid-template-columns: 1fr auto; gap: 10px 14px; align-items: end; } .finish p { grid-column: 1 / -1; }
    .passing { display: grid; } .passing a { display: grid; grid-template-columns: 92px 1fr; gap: 12px; align-items: center; padding: 10px 0; border-top: 1px solid var(--line); color: inherit; text-decoration: none; line-height: 1.35; } .passing a:first-child { border: 0; padding-top: 0; } .passing a:hover b { text-decoration: underline; }
    .passing .plate { justify-self: start; }
    .late { color: var(--amber); font-weight: 600; }
    .past + .past { border-top: 1px solid var(--line); margin-top: 16px; padding-top: 16px; }
    @media (max-width: 560px) { .finish { grid-template-columns: 1fr; } .hero { padding: 20px; } }
  `,
})
export class Shift {
  protected readonly store = inject(Store);
  protected readonly done = signal<string[]>([]);
  protected readonly notes = signal('');
  protected readonly to = signal('');
  protected readonly text = signal('');
  protected readonly about = signal('');
  protected readonly important = signal(false);
  protected readonly error = signal('');
  protected readonly open = computed(() => this.store.records().openVisits());
  protected readonly stuck = computed(() => this.open().filter((v) => v.activities.some((a) => a.status === 'AWAITING')));
  protected readonly baysUsed = computed(() => this.store.records().bayBoard().filter((b) => b.place.single && b.uses.length).length);
  protected readonly received = computed(() => this.store.records().openInstructions());
  protected readonly drafts = computed(() => this.store.records().draftInstructions());
  protected readonly left = computed(() => this.store.site.handoverChecks.length - this.done().length);
  protected readonly past = computed(() => this.store.records().handovers());
  protected where = (v: VisitView) => whereIs(this.store.site, v)?.activity.reportingPoint ?? v.activities[0].reportingPoint;
  protected missing = (v: { activities: { status: string; missing: string[] }[] }) => v.activities.find((a) => a.status === 'AWAITING')?.missing[0] ?? '';

  protected tick(check: string, on: boolean) {
    this.done.update((d) => (on ? [...d, check] : d.filter((c) => c !== check)));
  }
  protected add() {
    const r = this.store.run((c) => c.addInstruction({ text: this.text(), important: this.important(), visitId: this.about() }));
    this.error.set(r.ok ? '' : r.error);
    if (!r.ok) return scrollTo(0, 0);
    this.text.set('');
    this.about.set('');
    this.important.set(false);
    this.store.say('Saved for the next officer');
  }
  protected handOver() {
    if (this.text().trim()) {
      this.error.set('You have written an instruction but not added it. Choose Add instruction, or clear the box.');
      return scrollTo(0, 0);
    }
    const r = this.store.run((c) => c.handOver(this.to(), this.notes(), this.done()));
    this.error.set(r.ok ? '' : r.error);
    if (!r.ok) return scrollTo(0, 0);
    this.done.set([]);
    this.notes.set('');
    this.to.set('');
    this.store.say('Handover recorded');
    scrollTo(0, 0);
  }
}
