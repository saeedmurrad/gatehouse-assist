import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FIELD_LABELS } from '../../core/engine';
import { FIELD_NAMES, Rule } from '../../core/types';
import { Store } from '../store';
import { FORMAT } from '../ui/format';
import { Icon } from '../ui/icon';
import { TIP_TOPICS } from '../ui/tips';

const FROM_DRIVER: Record<string, string> = {
  JOB_NUMBER: 'Job number from the driver',
  PLANNED_DEPOT: 'Depot from the plan',
  TRAILER_NUMBER: 'Trailer number',
  OFFICE_DIRECTION: 'Call the office each time',
  YARD_DIRECTION: 'Call the Yardman each time',
};

@Component({
  imports: [FormsModule, Icon, FORMAT],
  template: `
    <div class="stack">
      <header class="pagehead"><div><h1>Rulebook</h1><p>What to enter, where to send the driver and what to say. Sample rules, version {{ store.site.rulesVersion }}, not approved by any supervisor.</p></div></header>
      <div class="row">
        <div class="searchbox"><app-icon name="search" /><input type="search" aria-label="Search" placeholder="Search the rulebook" [ngModel]="query()" (ngModelChange)="query.set($event)" autocomplete="off" /></div>
        <div class="chips">@for (t of tries; track t) { <button type="button" class="chip" [class.on]="query() === t" (click)="query.set(query() === t ? '' : t)">{{ t }}</button> }</div>
      </div>
      @if (tips().length) {
        <section class="panel" aria-labelledby="tips"><div class="phead"><h2 id="tips">Quick tips</h2><span class="muted small">{{ tips().length }}</span></div>
          @if (!query().trim()) { <div class="chips" role="group" aria-label="Tip topic">@for (t of topics; track t[0]) { <button type="button" class="chip" [class.on]="topic() === t[0]" [attr.aria-pressed]="topic() === t[0]" (click)="topic.set(t[0])">{{ t[1] }}</button> }</div> }
          <ul class="tipgrid">@for (t of tips(); track t.id) { <li><span class="ico"><app-icon [name]="t.icon" /></span><span><b>{{ t.title }}</b><br /><span class="muted">{{ t.text }}</span></span></li> }</ul></section>
      }
      <div class="split">
        <section class="panel"><div class="phead"><h2>Routes</h2><span class="muted small">{{ rules().length }}</span></div>
          <div>@for (r of rules(); track r.rule.id) {
            <details [open]="!!query().trim() && rules().length < 4">
              <summary><app-icon [name]="r.icon" />{{ r.title }} @if (r.pending) { <span class="badge wait">Not settled</span> }</summary>
              <div class="stack" style="padding: 4px 0 18px">
                <p>{{ r.why }}</p>
                <p class="muted small">{{ r.when }}</p>
                <dl class="facts">@for (f of r.fields; track f[0]) { <div><dt>{{ f[0] }}</dt><dd>{{ f[1] }}</dd></div> }</dl>
                @for (a of r.rule.actions; track a.text) { <div class="say"><span class="who">{{ kinds[a.kind] }}</span><p>{{ say(a.text) }}</p></div> }
                @for (q of r.questions; track q.id) { <p class="note wait"><b>Open question {{ q.id }}.</b> {{ q.text }}</p> }
              </div>
            </details>
          } @empty { <p class="empty">No route matches.</p> }</div>
        </section>
        <section class="panel"><div class="phead"><h2>Guidance</h2></div>
          <div>@for (g of guide(); track g.id) {
            <details [open]="!!query().trim()"><summary>{{ g.title }}</summary><ul style="margin: 0 0 14px; padding-left: 20px" class="stack tight">@for (l of g.lines; track l) { <li>{{ l }}</li> }</ul></details>
          } @empty { <p class="empty">No guidance matches.</p> }</div>
        </section>
      </div>
    </div>
  `,
  styles: `
    .tipgrid { list-style: none; margin: 14px 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); gap: 12px; }
    .tipgrid li { display: flex; gap: 12px; padding: 14px; border: 1px solid var(--line); border-radius: 11px; line-height: 1.45; }
    .ico { flex: none; width: 36px; height: 36px; border-radius: 9px; display: grid; place-items: center; background: var(--primary-soft); color: var(--primary); }
  `,
})
export class Rulebook {
  protected readonly store = inject(Store);
  protected readonly query = signal('');
  protected readonly tries = ['Pallets', 'Parcel Desk', 'Bay 5', 'Stamp', 'Printer', 'Emergency'];
  protected readonly kinds: Record<string, string> = { radio: 'Say on the radio', driver: 'Say to the driver', require: 'Check', note: 'Note' };
  private readonly all = this.store.site.rules.map((rule) => this.describe(rule));

  protected readonly rules = computed(() => this.all.filter((r) => this.hit(r.text)));
  protected readonly guide = computed(() => this.store.site.guide.filter((g) => this.hit([g.title, ...g.lines].join(' '))));
  protected readonly topics = TIP_TOPICS;
  protected readonly topic = signal(TIP_TOPICS[0][0]);
  protected readonly tips = computed(() => this.store.site.tips.filter((t) => (this.query().trim() ? this.hit(`${t.title} ${t.text}`) : t.at.includes(this.topic()))));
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
      rule, icon: m.goods ? this.store.goodsIcon(m.goods) : m.vehicleType === 'VAN' && !m.companyAliases ? 'truck' : this.store.goodsIcon(note.compatibleGoods?.[0] ?? ''), title: note.title, why: note.why, when: `Applies to: ${when}`, fields, questions, pending: fields.some((f) => f[1].startsWith('Not settled')),
      text: [note.title, note.why, when, ...fields.flat(), ...rule.actions.map((a) => a.text), ...questions.map((q) => q.text)].join(' '),
    };
  }
}
