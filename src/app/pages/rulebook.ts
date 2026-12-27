import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FIELD_LABELS } from '../../core/engine';
import { FIELD_NAMES, Rule } from '../../core/types';
import { Store } from '../store';
import { FORMAT } from '../ui/format';

const FROM_DRIVER: Record<string, string> = {
  JOB_NUMBER: 'Job number from the driver',
  PLANNED_DEPOT: 'Depot from the plan',
  TRAILER_NUMBER: 'Trailer number',
  OFFICE_DIRECTION: 'Call the office each time',
  YARD_DIRECTION: 'Call the Yard Team each time',
};

@Component({
  imports: [FormsModule, FORMAT],
  template: `
    <div class="stack">
      <h1>Rulebook</h1>
      <p class="lead">What to enter, where to send the driver and what to say. These are sample rules, version {{ store.site.rulesVersion }}, and no supervisor has approved them.</p>
      <label class="field" style="max-width: 520px"><span>Search</span><input type="search" [ngModel]="query()" (ngModelChange)="query.set($event)" autocomplete="off" /><small>Try a load, a company, a door, or a word such as stamp or printer.</small></label>
      <div class="split">
        <section class="panel"><h2>Routes</h2>
          <div>@for (r of rules(); track r.rule.id) {
            <details [open]="!!query().trim() && rules().length < 4">
              <summary>{{ r.title }} @if (r.pending) { <span class="badge wait">Not settled</span> }</summary>
              <div class="stack" style="padding: 4px 0 18px">
                <p>{{ r.why }}</p>
                <p class="muted small">{{ r.when }}</p>
                <dl class="facts">@for (f of r.fields; track f[0]) { <div><dt>{{ f[0] }}</dt><dd>{{ f[1] }}</dd></div> }</dl>
                @for (a of r.rule.actions; track a.text) { <p class="say"><span class="small muted">{{ kinds[a.kind] }}</span><br />{{ say(a.text) }}</p> }
                @for (q of r.questions; track q.id) { <p class="note wait"><b>Open question {{ q.id }}.</b> {{ q.text }}</p> }
              </div>
            </details>
          } @empty { <p class="empty">No route matches.</p> }</div>
        </section>
        <section class="panel"><h2>Guidance</h2>
          <div>@for (g of guide(); track g.id) {
            <details [open]="!!query().trim()"><summary>{{ g.title }}</summary><ul style="margin: 0 0 14px; padding-left: 20px" class="stack tight">@for (l of g.lines; track l) { <li>{{ l }}</li> }</ul></details>
          } @empty { <p class="empty">No guidance matches.</p> }</div>
        </section>
      </div>
    </div>
  `,
})
export class Rulebook {
  protected readonly store = inject(Store);
  protected readonly query = signal('');
  protected readonly kinds: Record<string, string> = { radio: 'Say on the radio', driver: 'Say to the driver', require: 'Check', note: 'Note' };
  private readonly all = this.store.site.rules.map((rule) => this.describe(rule));

  protected readonly rules = computed(() => this.all.filter((r) => this.hit(r.text)));
  protected readonly guide = computed(() => this.store.site.guide.filter((g) => this.hit([g.title, ...g.lines].join(' '))));
  protected say = (text: string) => text.replace('{company}', '[company]').replace('{reference}', '[job number]');

  private hit(text: string) {
    return this.query().trim().toLowerCase().split(/\s+/).every((w) => text.toLowerCase().includes(w));
  }
  private describe(rule: Rule) {
    const { site } = this.store;
    const note = site.notes[rule.id];
    const m = rule.match;
    const fields = FIELD_NAMES.filter((f) => rule.fields[f]).map((f): [string, string] => {
      const { value, status } = rule.fields[f]!;
      if (!value || status !== 'CONFIRMED') return [FIELD_LABELS[f], 'Not settled, ask'];
      if (value === 'DEPOT_OR_COMPANY') return [FIELD_LABELS[f], `${rule.fields.depot?.value}, the company name, or both`];
      return [FIELD_LABELS[f], FROM_DRIVER[value] ?? site.points[value] ?? value];
    });
    const when = [
      m.purpose && (m.purpose === 'COLLECTING' ? 'Collecting' : 'Delivering'),
      m.goods && this.store.goods(m.goods),
      m.vehicleType && (m.vehicleType === 'VAN' ? 'Van' : 'Rigid'),
      m.companyAliases?.join(' or '),
    ].filter(Boolean).join(', ');
    const questions = site.questions.filter((q) => rule.questionIds?.includes(q.id));
    return {
      rule, title: note.title, why: note.why, when: `Applies to: ${when}`, fields, questions, pending: fields.some((f) => f[1].startsWith('Not settled')),
      text: [note.title, note.why, when, ...fields.flat(), ...rule.actions.map((a) => a.text), ...questions.map((q) => q.text)].join(' '),
    };
  }
}
