import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Store } from '../store';

const PROMPTS = [
  ['arrival', 'Sign in: are the questions in the order you would ask them?'],
  ['words', 'Are any words on screen different from the ones your team uses?'],
  ['slow', 'What would slow you down at a busy gate?'],
  ['leaving', 'Sign out: is anything missing when a vehicle leaves?'],
  ['pass', 'Gate pass: what must be on it?'],
  ['other', 'Anything else?'],
];

@Component({
  imports: [FormsModule],
  template: `
    <div class="stack" style="max-width: 760px">
      <header class="pagehead"><div><h1>Feedback</h1><p>Yusuf, write your thoughts here as you try the demo. They stay in this browser until you copy them and send them back yourself.</p></div></header>
      <p class="note wait">Please describe things in general terms. Leave out real vehicles, companies, people and site instructions.</p>
      <div class="panel stack">
        @for (p of prompts; track p[0]) {
          <label class="field"><span>{{ p[1] }}</span><textarea [ngModel]="answers[p[0]]" (ngModelChange)="answers[p[0]] = $event" (blur)="save(p[0])"></textarea></label>
        }
        <div class="row"><button type="button" class="btn primary" (click)="copy()">Copy all answers</button></div>
      </div>
      <section class="stack tight">
        <h2>Start again</h2>
        <p>Restoring the dummy data removes everything you have signed in or out, and your feedback.</p>
        <div><button type="button" class="btn danger" (click)="reset()">Restore dummy data</button></div>
      </section>
    </div>
  `,
})
export class Feedback {
  protected readonly store = inject(Store);
  protected readonly prompts = PROMPTS;
  protected answers: Record<string, string> = { ...this.store.core.answers() };

  protected save(key: string) {
    if ((this.answers[key] ?? '') === (this.store.core.answers()[key] ?? '')) return;
    const r = this.store.run((c) => c.saveAnswer(key, this.answers[key]));
    if (!r.ok) this.store.say(r.error);
  }
  protected copy() {
    const text = PROMPTS.filter(([k]) => this.answers[k]?.trim()).map(([k, q]) => `${q}\n${this.answers[k].trim()}`).join('\n\n');
    if (text) this.store.copy(text);
    else this.store.say('Write something first');
  }
  protected reset() {
    if (!confirm('Restore the dummy data? Your bookings and feedback in this browser will be removed.')) return;
    this.store.resetDemo();
    this.answers = {};
  }
}
