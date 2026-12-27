import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Decision } from '../../core/types';
import { Store } from '../store';
import { FORMAT } from './format';

/** Records who decided whether a vehicle may leave with something missing. */
@Component({
  selector: 'app-decision',
  imports: [FormsModule, FORMAT],
  template: `
    <div class="note wait stack" role="group" [attr.aria-label]="label()">
      <p><b>{{ say() }}</b></p>
      @for (d of made(); track d.id) { <p><span [class]="d.decision === 'AUTHORISED' ? 'badge ok' : 'badge wait'">{{ d.decision === 'AUTHORISED' ? 'May leave' : 'Wait' }}</span> {{ d.authorisedBy }} at {{ d.at | ukTime }}: {{ d.reason }}</p> }
      <div class="fields">
        <label class="field"><span>Who decided</span><input [ngModel]="by()" (ngModelChange)="by.set($event)" autocomplete="off" /></label>
        <label class="field"><span>What they said</span><input [ngModel]="said()" (ngModelChange)="said.set($event)" autocomplete="off" /></label>
      </div>
      @if (error()) { <p class="note stop" role="alert">{{ error() }}</p> }
      <div class="row"><button type="button" class="btn" (click)="record('AUTHORISED')">Record: may leave</button><button type="button" class="btn" (click)="record('WAIT')">Record: must wait</button></div>
    </div>
  `,
})
export class DecisionBox {
  readonly activity = input.required<string>();
  readonly about = input.required<Decision['about']>();
  readonly label = input.required<string>();
  readonly say = input.required<string>();
  private readonly store = inject(Store);
  protected readonly by = signal('');
  protected readonly said = signal('');
  protected readonly error = signal('');
  protected readonly made = computed(() => this.store.records().decisions(this.activity()).filter((d) => d.about === this.about()));

  protected record(decision: Decision['decision']) {
    const r = this.store.run((c) => c.recordDecision(this.activity(), decision, this.by(), this.said(), this.about()));
    this.error.set(r.ok ? '' : r.error);
    if (!r.ok) return;
    this.by.set('');
    this.said.set('');
    this.store.say('Decision recorded');
  }
}
