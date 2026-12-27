import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { missingItems } from '../../core/engine';
import { emptyDraft } from '../../core/gatehouse';
import { Draft, Purpose, VehicleType } from '../../core/types';
import { Store } from '../store';
import { EntryEditor } from '../ui/entry-editor';
import { FORMAT } from '../ui/format';
import { Icon } from '../ui/icon';
import { Tips } from '../ui/tips';
import { YardMap } from '../ui/yard-map';

/** Side views drawn on a 74 by 34 grid. */
const SHAPES: Record<VehicleType, string> = {
  VAN: 'M6 26V12a3 3 0 0 1 3-3h30l12 8 7 2a3 3 0 0 1 2 3v4zM42 11v7h10',
  RIGID: 'M4 26V6h38v20zM44 26V12h12l8 8v6z',
  ARTIC: 'M2 24V5h46v19zM51 26V10h10l8 9v7z',
  OTHER: 'M8 26V14h22v-6h14l10 9 10 2v7z',
};
const WHEELS: Record<VehicleType, number[]> = { VAN: [18, 50], RIGID: [14, 32, 54], ARTIC: [10, 20, 40, 60], OTHER: [20, 52] };

@Component({
  imports: [FormsModule, RouterLink, EntryEditor, Icon, Tips, YardMap, FORMAT],
  template: `
    <div class="stack">
      <header class="pagehead"><div><h1>Sign in a vehicle</h1><p>Four short steps. Nothing is saved until the last one.</p></div></header>
      <ol class="steps">
        @for (name of ['Vehicle', 'Company and load', 'Check details', 'Save']; track name; let i = $index) {
          <li [class.now]="step() === i + 1" [class.done]="step() > i + 1" [attr.aria-current]="step() === i + 1 ? 'step' : null">{{ i + 1 }}. {{ name }}</li>
        }
      </ol>
      @if (error()) { <p class="note stop" role="alert">{{ error() }}</p> }
      @if (fromPlan && step() < 3) { <p class="note ok"><b>From the daily plan.</b> Reference {{ fromPlan }} for {{ company() }} is filled in as a standard collection. Check the vehicle as usual.</p> }

      @if (step() < 3) {
        <div class="split">
          @if (step() === 1) {
            <form class="panel stack" (ngSubmit)="toCompany()">
              <label class="field"><span>Registration</span>
                <input class="reg" name="reg" autocomplete="off" placeholder="AB12 CDE" [ngModel]="registration()" (ngModelChange)="registration.set($event); checked.set(false)" /></label>
              <label class="check"><input type="checkbox" name="checked" [ngModel]="checked()" (ngModelChange)="checked.set($event)" /><span>I have looked at the vehicle and this is its registration</span></label>
              @for (v of duplicates(); track v.id) {
                <div class="note wait stack tight">
                  <p><b>{{ v.registration }} already has an open visit</b>, {{ v.company }}, in at {{ v.arrivedAt | ukTime }}. If this is the same visit, <a [routerLink]="['/visit', v.id]">open it and add an entry</a>.</p>
                  <label class="field"><span>If it is a separate visit, say why</span><input name="dup" [ngModel]="duplicateReason()" (ngModelChange)="duplicateReason.set($event)" autocomplete="off" /></label>
                </div>
              }
              @if (restriction(); as n) {
                <div class="note stop stack tight" role="alert">
                  <p><b>Stop. There is a notice about {{ n.registration }}.</b> {{ n.text }} Only {{ n.authorisers }} can authorise it.</p>
                  <label class="field"><span>Who authorised it? Leave this empty if nobody has yet.</span><input name="authorised" autocomplete="off" [ngModel]="authorisedBy()" (ngModelChange)="authorisedBy.set($event)" /></label>
                  <p class="small">Sign it in either way, so the arrival is on record. It cannot be sent in until an authoriser is recorded.</p>
                </div>
              }
              <fieldset><legend>Vehicle</legend><div class="tiles vehicles">
                @for (v of vehicles; track v) {
                  <label><input type="radio" name="vehicle" [value]="v" [ngModel]="vehicle()" (ngModelChange)="setVehicle(v)" />
                    <svg class="veh" viewBox="0 0 74 34" aria-hidden="true"><path [attr.d]="shapes[v]" />@for (w of wheels[v]; track w) { <circle [attr.cx]="w" cy="27" r="4.5" /> }</svg>{{ v | words }}</label>
                }
              </div></fieldset>
              @if (vehicle() === 'ARTIC') {
                <label class="field" style="max-width: 300px"><span>Trailer number</span><input name="trailer" autocomplete="off" [ngModel]="trailer()" (ngModelChange)="trailer.set($event)" /><small>Read it from the trailer. Leave it empty if you cannot see it yet.</small></label>
              }
              <div class="actionbar row"><button class="btn primary lg">Next<app-icon name="arrow-right" /></button></div>
            </form>
          } @else {
            <form class="panel stack" (ngSubmit)="toDetails()">
              <div class="field"><label for="company">Company</label>
                <input id="company" name="company" list="companies" autocomplete="off" [ngModel]="company()" (ngModelChange)="company.set($event)" />
                <datalist id="companies">@for (c of store.site.companies; track c.name) { <option [value]="c.name"></option> }</datalist>
                <div class="chips">@for (c of store.site.companies; track c.name) { <button type="button" class="chip" [class.on]="company() === c.name" (click)="company.set(c.name)">{{ c.name | titlecase }}</button> }</div>
                <small>A company that is not listed is fine, but it will not choose a route.</small></div>
              <fieldset><legend>Is the driver collecting or delivering?</legend><div class="choices">
                @for (p of purposeChoices; track p[0]) { <label><input type="radio" name="purpose" [value]="p[0]" [ngModel]="purpose()" (ngModelChange)="purpose.set($event)" />{{ p[1] }}</label> }
              </div></fieldset>
              @for (p of purposes(); track p) {
                <fieldset><legend>What are they {{ p === 'COLLECTING' ? 'collecting' : 'delivering' }}?</legend><div class="tiles">
                  @for (g of store.site.goods; track g.code) {
                    <label><input type="radio" [name]="'goods' + p" [attr.name]="'goods' + p" [value]="g.code" [ngModel]="goods()[p]" (ngModelChange)="setGoods(p, $event)" /><app-icon [name]="g.icon" [size]="22" />{{ g.label }}</label>
                  }
                </div></fieldset>
              }
              @if (purposes().length === 2) { <p class="note">This makes two entries on one visit. The vehicle unloads first, then reports for the collection.</p> }
              <div class="actionbar row"><button class="btn primary lg">Next<app-icon name="arrow-right" /></button><button type="button" class="btn lg" (click)="go(1)">Back</button></div>
            </form>
          }
          <aside class="panel flush ticket" aria-label="This booking so far">
            <div class="mapwrap fit flat"><app-yard-map [plain]="true" [visits]="open()" [still]="true" /></div>
            <div class="stack tight" style="padding: 18px 20px 20px">
              <p class="small muted">This booking so far</p>
              <div class="row"><span class="plate lg">{{ registration().trim().toUpperCase() || 'REG' }}</span>
                @if (vehicle(); as v) { <span class="badge">{{ v | words }}</span> }</div>
              <p class="strong">{{ company() || 'Company not entered yet' }}</p>
              <p class="muted">{{ open().length }} vehicles are already here. The plan shows which bays are in use.</p>
              <app-tips [at]="step() === 1 ? 'VEHICLE' : 'LOAD'" />
            </div>
          </aside>
        </div>
      }
      @if (step() === 3) {
        @for (d of drafts(); track d.purpose; let i = $index) {
          <section class="stack">
            @if (drafts().length > 1) { <h2>{{ i + 1 }}. {{ d.purpose === 'DELIVERING' ? 'Delivery, unload first' : 'Then collection' }}</h2> }
            <app-entry-editor [company]="company()" [vehicle]="vehicle()!" [sharedTrailer]="i ? drafts()[0].trailer : null" [draft]="d" (draftChange)="setDraft(i, $event)" />
          </section>
        }
        <div class="actionbar row"><button type="button" class="btn primary lg" (click)="go(4)">Next<app-icon name="arrow-right" /></button><button type="button" class="btn lg" (click)="go(2)">Back</button></div>
      }
      @if (step() === 4) {
        <div class="split">
          <div class="panel stack divided">
            <div class="row"><span class="plate lg">{{ registration().trim().toUpperCase() }}</span><span class="strong">{{ company() }}</span><span class="badge">{{ vehicle()! | words }}</span></div>
            @for (d of drafts(); track d.purpose; let i = $index) {
              <div class="stack">
                <h2 class="load"><app-icon [name]="store.goodsIcon(d.goods)" />{{ d.purpose | words }} {{ store.goods(d.goods).toLowerCase() }}</h2>
                <dl class="facts">
                  <div><dt>Trailer</dt><dd>{{ drafts()[0].trailer || 'Not confirmed' }}</dd></div>
                  <div><dt>Reference</dt><dd>{{ d.reference || 'Not confirmed' }}</dd></div>
                  <div><dt>Depot</dt><dd>{{ d.depot || 'Not confirmed' }}</dd></div>
                  <div><dt>Send to</dt><dd>{{ d.reportingPoint || 'Not confirmed' }}</dd></div>
                </dl>
                @if (missing()[i].length) { <p class="note wait"><b>This entry will be saved as awaiting confirmation.</b> {{ missing()[i].join(' ') }}</p> }
              </div>
            }
            @if (restriction(); as n) {
              @if (authorisedBy().trim()) { <p class="note ok"><b>Entry authorised by {{ authorisedBy().trim() }}.</b> This is recorded with the arrival.</p> }
              @else { <p class="note stop"><b>Not authorised yet.</b> {{ n.registration }} stays at the gate until {{ n.authorisers }} authorises it.</p> }
            }
            <div class="stack tight">
              <p class="muted">Saving records the arrival. You confirm entry separately, once the vehicle goes in.</p>
              <div class="row">
                <button type="button" class="btn primary lg" (click)="save()"><app-icon name="check" />{{ complete() ? 'Save booking' : 'Save, awaiting confirmation' }}</button>
                <button type="button" class="btn lg" (click)="go(3)">Back</button>
              </div>
            </div>
          </div>
          <aside class="panel flush"><div class="mapwrap fit flat"><app-yard-map [plain]="true" [visits]="open()" [route]="drafts()[0].reportingPoint" [still]="true" /></div>
            <p style="padding: 14px 20px 16px" class="muted">{{ drafts()[0].reportingPoint ? 'The dotted line is the way in to ' + drafts()[0].reportingPoint + '.' : 'No route yet. The vehicle waits at the gate until someone confirms it.' }}</p></aside>
        </div>
      }
    </div>
  `,
  styles: `
    .flat { border-radius: 0; }
    .vehicles { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .veh path { fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linejoin: round; stroke-linecap: round; }
    .veh circle { fill: var(--surface); stroke: currentColor; stroke-width: 2.4; }
    @media (max-width: 560px) { .vehicles { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  `,
})
export class BookIn {
  protected readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly requestId = crypto.randomUUID();
  protected readonly vehicles: VehicleType[] = ['VAN', 'RIGID', 'ARTIC', 'OTHER'];
  protected readonly shapes = SHAPES;
  protected readonly wheels = WHEELS;
  protected readonly purposeChoices = [['DELIVERING', 'Delivering'], ['COLLECTING', 'Collecting'], ['BOTH', 'Both']] as const;

  protected readonly step = signal(1);
  protected readonly error = signal('');
  protected readonly registration = signal('');
  protected readonly checked = signal(false);
  protected readonly duplicateReason = signal('');
  protected readonly authorisedBy = signal('');
  protected readonly vehicle = signal<VehicleType | null>(null);
  protected readonly trailer = signal('');
  protected readonly company = signal('');
  protected readonly purpose = signal<Purpose | 'BOTH' | ''>('');
  protected readonly goods = signal<Record<Purpose, string>>({ COLLECTING: '', DELIVERING: '' });
  protected readonly drafts = signal<Draft[]>([]);
  private route = '';
  /** Set when the officer came here from a load on the daily plan. */
  protected readonly fromPlan = inject(ActivatedRoute).snapshot.queryParamMap.get('reference') ?? '';

  constructor() {
    this.registration.set(inject(ActivatedRoute).snapshot.queryParamMap.get('reg') ?? '');
    const company = inject(ActivatedRoute).snapshot.queryParamMap.get('company');
    if (!this.fromPlan || !company) return;
    this.company.set(company);
    this.purpose.set('COLLECTING');
    this.goods.set({ COLLECTING: 'STANDARD', DELIVERING: '' });
  }

  protected readonly open = computed(() => this.store.records().openVisits());
  protected readonly duplicates = computed(() => this.store.records().openWithExactly(this.registration()));
  /** The notice that says this vehicle must not enter without authorisation, if there is one. */
  protected readonly restriction = computed(() => this.store.records().restriction(this.registration()));
  protected readonly purposes = computed<Purpose[]>(() => {
    const p = this.purpose();
    return p === 'BOTH' ? ['DELIVERING', 'COLLECTING'] : p ? [p] : [];
  });
  protected readonly missing = computed(() =>
    this.drafts().map((d, i) =>
      missingItems(
        this.store.core.evaluate({ company: this.company(), vehicle: this.vehicle()!, purpose: d.purpose, goods: d.goods, trailer: this.drafts()[0].trailer.trim() }),
        d, i > 0)),
  );
  protected readonly complete = computed(() => this.missing().every((m) => !m.length));

  protected go(step: number) {
    this.error.set('');
    this.step.set(step);
    scrollTo(0, 0);
  }
  protected setVehicle(v: VehicleType) {
    this.vehicle.set(v);
    if (v !== 'ARTIC') this.trailer.set('');
  }
  protected setGoods(p: Purpose, code: string) {
    this.goods.update((g) => ({ ...g, [p]: code }));
  }
  protected setDraft(i: number, d: Draft) {
    this.drafts.update((all) => all.map((x, j) => (j === i ? d : x)));
  }
  protected toCompany() {
    if (!this.registration().trim()) return this.error.set('Enter the registration.');
    if (!this.checked()) return this.error.set('Look at the vehicle and tick the box to confirm its registration.');
    if (this.duplicates().length && !this.duplicateReason().trim()) return this.error.set('This registration already has an open visit. Open that visit, or say why this one is separate.');
    if (!this.vehicle()) return this.error.set('Choose the vehicle type.');
    this.go(2);
  }
  protected toDetails() {
    if (!this.company().trim()) return this.error.set('Enter the company.');
    if (!this.purpose()) return this.error.set('Choose collecting, delivering or both.');
    if (this.purposes().some((p) => !this.goods()[p])) return this.error.set('Choose the load. If you do not know it, choose "Not known yet".');
    const route = JSON.stringify([this.company(), this.vehicle(), this.trailer(), this.purposes().map((p) => [p, this.goods()[p]])]);
    // Going back and changing nothing keeps what was typed. Changing the route starts the details again.
    if (route !== this.route) {
      this.drafts.set(this.purposes().map((p) => ({ ...emptyDraft(p, this.goods()[p]), trailer: this.trailer(), reference: p === 'COLLECTING' && this.goods()[p] === 'STANDARD' ? this.fromPlan : '' })));
    }
    this.route = route;
    this.go(3);
  }
  protected save() {
    const r = this.store.run((c) =>
      c.createVisit({
        requestId: this.requestId, registration: this.registration(), registrationChecked: this.checked(), vehicle: this.vehicle()!, company: this.company(),
        duplicateReason: this.duplicateReason(), authorisedBy: this.authorisedBy(), drafts: this.drafts(),
      }),
    );
    if (!r.ok) return this.error.set(r.error);
    this.store.say('Booking saved');
    this.router.navigate(['/visit', r.value.id]);
  }
}
