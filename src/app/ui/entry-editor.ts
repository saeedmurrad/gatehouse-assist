import { Component, computed, effect, inject, input, model, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FIELD_LABELS, changedFields, missingItems, needsAdvice, byRadio, reach } from '../../core/engine';
import { Draft, FIELD_NAMES, FieldKind, FieldName, VehicleType } from '../../core/types';
import { Store } from '../store';
import { Icon } from './icon';
import { NoticeList } from './notices';
import { PlanCheck } from './plan-check';
import { YardMap } from './yard-map';

let nextId = 0;

/** One collection or delivery: suggested values on the left, what to say and where to send on the right. */
@Component({
  selector: 'app-entry-editor',
  imports: [FormsModule, Icon, NoticeList, PlanCheck, YardMap],
  template: `
    @let e = evaluation();
    <div class="split">
      <div class="panel stack">
        @if (showLoad()) {
          <div class="fields">
            <label class="field"><span>Purpose</span>
              <select [ngModel]="draft().purpose" (ngModelChange)="patch({ purpose: $event })"><option value="COLLECTING">Collecting</option><option value="DELIVERING">Delivering</option></select>
            </label>
            <label class="field"><span>Load</span>
              <select [ngModel]="draft().goods" (ngModelChange)="patch({ goods: $event })">@for (g of store.site.goods; track g.code) { <option [value]="g.code">{{ g.label }}</option> }</select>
            </label>
          </div>
        }
        @if (e.clarify) {
          <div class="note stop"><b>{{ e.why }}</b><p>{{ e.clarify }}</p></div>
        } @else {
          @if (e.outcome === 'REVIEW') {
            <div class="note wait"><b>No single rule fits.</b> {{ e.why }}
              @if (e.candidates.length) { <ul>@for (c of e.candidates; track c.id) { <li>Possible: {{ c.title }}</li> }</ul> }
            </div>
          }
          <div class="fields">
            @for (f of fields(); track f) {
              @let s = e.fields[f];
              <div class="field">
                <div class="row between"><label [attr.for]="id + f">{{ labels[f] }}</label><span [class]="'badge ' + tone[s.kind]">{{ s.kind === 'ADVICE' && byRadio(store.site, e.ask) ? 'Radio to confirm' : kinds[s.kind] }}</span></div>
                <input [id]="id + f" [attr.list]="f === 'depot' ? id + 'depots' : f === 'reportingPoint' ? id + 'places' : s.options ? id + f + 'options' : null" autocomplete="off"
                  [ngModel]="draft()[f]" (ngModelChange)="edit(f, $event)" [attr.aria-describedby]="id + f + 'note'" />
                @if (s.options) { <datalist [id]="id + f + 'options'">@for (o of s.options; track o) { <option [value]="o"></option> }</datalist> }
                <small [id]="id + f + 'note'">{{ s.note }}@if (s.options) { Choices: {{ s.options.join(', ') }}. }</small>
              </div>
            }
            <datalist [id]="id + 'depots'">@for (d of store.site.depots; track d) { <option [value]="d"></option> }</datalist>
            <datalist [id]="id + 'places'">@for (p of store.site.places; track p.name) { <option [value]="p.name"></option> }</datalist>
          </div>
          @if (planned()) { <app-plan-check [reference]="draft().reference" [company]="company()" [ignoreVisit]="visitId()" [depot]="draft().depot" (fill)="edit('depot', $event)" /> }
          @for (u of taken(); track u.visit.id) {
            <p class="note stop" role="alert"><b>{{ draft().reportingPoint }} is {{ u.state === 'IN_USE' ? 'in use by' : 'allocated to' }} {{ u.visit.registration }}.</b> Check before you send a second vehicle there.</p>
          }
          @if (advice()) {
            <fieldset class="note stack tight">
              <legend class="strong" style="float: left; width: 100%">Advice you were given</legend>
              <p class="small muted">{{ reach(store.site, e.ask) }}, enter the values above as they told you, and record it here.</p>
              <div class="fields">
                <label class="field"><span>Who answered</span><input [ngModel]="draft().adviceFrom" (ngModelChange)="patch({ adviceFrom: $event })" autocomplete="off" /></label>
                <label class="field"><span>What they said (optional)</span><input [ngModel]="draft().adviceNote" (ngModelChange)="patch({ adviceNote: $event })" autocomplete="off" /></label>
              </div>
            </fieldset>
          }
          @if (changed().length) {
            <label class="field"><span>Why did you change the suggested {{ changed().join(' and ') }}?</span>
              <input [ngModel]="draft().overrideReason" (ngModelChange)="patch({ overrideReason: $event })" autocomplete="off" /></label>
          }
          @for (a of e.acknowledge; track a.index) {
            <label class="check"><input type="checkbox" [ngModel]="draft().acks.includes(a.index)" (ngModelChange)="tick(a.index, $event)" /><span>{{ a.text }}</span></label>
          }
        }
        @if (missing().length) {
          <div class="note wait"><b>Still needed</b><ul>@for (m of missing(); track m) { <li>{{ m }}</li> }</ul></div>
        } @else { <p class="note ok"><b>Complete.</b> Nothing else is needed for this entry.</p> }
      </div>

      <aside class="panel flush" aria-label="What to do">
        <div class="mapwrap fit flat"><app-yard-map [plain]="true" [visits]="open()" [route]="draft().reportingPoint" [still]="true" /></div>
        <div class="stack guide">
          <div class="stack tight">
            <p class="small muted">{{ e.title }}@if (e.ruleId) { <span>, rule {{ e.ruleId }}</span> }</p>
            @if (!e.clarify) { <p class="sendto">{{ draft().reportingPoint ? 'Send to ' + draft().reportingPoint : 'Keep the driver here. Route not confirmed yet.' }}</p> }
            @if (e.outcome === 'MATCHED') { <p class="muted">{{ e.why }}</p> }
          </div>
          @for (r of e.say; track r.text) {
            <div class="say"><span class="who"><app-icon [name]="r.by === 'RADIO' ? 'radio' : 'phone'" [size]="15" />{{ reach(store.site, r.to) }}</span><p>“{{ filled(r.text) }}”</p>
              <button type="button" class="btn quiet sm" (click)="store.copy(filled(r.text))"><app-icon name="copy" [size]="15" />Copy</button></div>
          }
          @for (d of e.driver; track d) {
            <div class="say"><span class="who"><app-icon name="megaphone" [size]="15" />Say to the driver</span><p>“{{ d }}”</p>
              <button type="button" class="btn quiet sm" (click)="store.copy(d)"><app-icon name="copy" [size]="15" />Copy</button></div>
          }
          @for (n of e.notes; track n) { <p class="note">{{ n }}</p> }
          @for (w of e.warnings; track w) { <p class="note wait">{{ w }}</p> }
          @if (draft().purpose === 'COLLECTING' && reminders().length) {
            <div class="stack tight"><p class="small muted">Notices for collections</p><app-notice-list [notices]="reminders()" /></div>
          }
        </div>
      </aside>
    </div>
  `,
  styles: `.flat { border-radius: 0; } .guide { padding: 18px 20px 20px; }`,
})
export class EntryEditor {
  readonly company = input.required<string>();
  readonly vehicle = input.required<VehicleType>();
  /** Second and later entries share the trailer already recorded on the visit. */
  readonly sharedTrailer = input<string | null>(null);
  readonly showLoad = input(false);
  /** The visit this entry belongs to once it is saved, so the plan check does not count it twice. */
  readonly visitId = input('');
  readonly draft = model.required<Draft>();

  protected readonly store = inject(Store);
  protected readonly id = `entry${nextId++}-`;
  protected readonly labels = FIELD_LABELS;
  protected readonly reach = reach;
  protected readonly byRadio = byRadio;
  protected readonly kinds: Record<FieldKind, string> = { SUGGESTED: 'Suggested', DRIVER: 'Ask or read', ADVICE: 'Phone to confirm', PENDING: 'Not settled' };
  protected readonly tone: Record<FieldKind, string> = { SUGGESTED: 'ok', DRIVER: '', ADVICE: 'wait', PENDING: 'wait' };
  protected readonly open = computed(() => this.store.records().openVisits());

  /** Standard collections come with a job number, which is what the daily plan lists. */
  protected readonly reminders = computed(() => this.store.records().notices().filter((n) => n.collections));
  protected readonly planned = computed(() => this.draft().purpose === 'COLLECTING' && this.draft().goods === 'STANDARD');
  private readonly shared = computed(() => this.sharedTrailer() !== null);
  protected readonly fields = computed(() => FIELD_NAMES.filter((f) => f !== 'trailer' || !this.shared()));
  // Only the inputs that affect a rule, so typing a reference does not re-run the suggestions.
  private readonly purpose = computed(() => this.draft().purpose);
  private readonly goods = computed(() => this.draft().goods);
  private readonly trailer = computed(() => this.sharedTrailer() ?? this.draft().trailer);
  readonly evaluation = computed(() =>
    this.store.core.evaluate({ company: this.company(), vehicle: this.vehicle(), purpose: this.purpose(), goods: this.goods(), trailer: this.trailer().trim() }),
  );
  /** Vehicles that already have the bay typed here. */
  protected readonly taken = computed(() => this.store.records().bayTaken(this.draft().reportingPoint, this.visitId()));
  protected readonly missing = computed(() => missingItems(this.evaluation(), this.draft(), this.shared()));
  protected readonly advice = computed(() => needsAdvice(this.evaluation(), this.shared()));
  protected readonly changed = computed(() => changedFields(this.evaluation(), this.draft(), this.shared()).map((f) => FIELD_LABELS[f].toLowerCase()));

  private readonly edited = new Set<FieldName>();
  private route = '';

  constructor() {
    effect(() => {
      const e = this.evaluation();
      const route = [this.company(), this.vehicle(), this.purpose(), this.goods()].join('|');
      untracked(() => {
        const d = this.draft();
        const next: Draft = { ...d };
        if (!this.route) {
          // Reopening an entry: anything that differs from the suggestion was the officer's choice.
          for (const f of FIELD_NAMES) if (d[f] && d[f] !== e.fields[f].value) this.edited.add(f);
        } else if (this.route !== route) {
          this.edited.clear();
          Object.assign(next, { reference: '', depot: '', reportingPoint: '', adviceFrom: '', adviceNote: '', overrideReason: '', acks: [] });
        }
        this.route = route;
        for (const f of FIELD_NAMES) if (!this.edited.has(f) && e.fields[f].kind === 'SUGGESTED') next[f] = e.fields[f].value;
        if (JSON.stringify(next) !== JSON.stringify(d)) this.draft.set(next);
      });
    });
  }
  protected patch(change: Partial<Draft>) {
    this.draft.update((d) => ({ ...d, ...change }));
  }
  protected edit(f: FieldName, value: string) {
    this.edited.add(f);
    this.patch({ [f]: value });
  }
  protected tick(index: number, on: boolean) {
    this.patch({ acks: on ? [...this.draft().acks, index] : this.draft().acks.filter((i) => i !== index) });
  }
  protected filled(text: string) {
    return text.replace('[job number]', this.draft().reference || '[job number]');
  }
}
