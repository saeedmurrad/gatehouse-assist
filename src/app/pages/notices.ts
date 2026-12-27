import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Store } from '../store';
import { FORMAT } from '../ui/format';
import { Icon } from '../ui/icon';

@Component({
  imports: [FormsModule, RouterLink, Icon, FORMAT],
  template: `
    <div class="stack">
      <header class="pagehead"><div><h1>Notices</h1><p>Quick reminders for whoever is on duty. Each one is shown at the start of a shift, stays on Home, and comes up again in Sign in where it applies.</p></div>
        <div class="row no-print"><a class="btn" routerLink="/" (click)="store.noticesShown.set(false)"><app-icon name="bell" />Show them on Home again</a></div></header>

      <div class="split">
        <div class="stack">
          @for (n of notices(); track n.id) {
            <article class="panel card" [class.vehicle]="!!n.registration">
              <span class="ico"><app-icon [name]="n.icon" [size]="22" /></span>
              <div class="stack tight">
                <h2>{{ n.title }}</h2>
                <p>{{ n.text }}@if (n.registration) { &ngsp;Only {{ n.authorisers }} can authorise it. }</p>
                <div class="row tags">
                  @if (n.registration) { <span class="plate">{{ n.registration }}</span><span class="badge stop">Stopped at Sign in until someone authorises it</span> }
                  @if (n.collections) { <span class="badge wait">Repeated beside every collection</span> }
                  @if (!n.registration && !n.collections) { <span class="badge">Start of shift and Home</span> }
                </div>
                <p class="muted small">Posted by {{ n.postedBy }}, {{ n.postedAt | ukDate }} at {{ n.postedAt | ukTime }}.</p>
              </div>
              @if (store.role() === 'SUPERVISOR') { <button type="button" class="btn quiet sm no-print" (click)="remove(n.id, n.title)"><app-icon name="trash-2" [size]="15" />Take down</button> }
            </article>
          } @empty { <p class="panel empty">No notices are up.</p> }
        </div>

        @if (store.role() === 'SUPERVISOR') {
          <form class="panel stack" aria-label="Post a notice" (ngSubmit)="post()">
            <h2>Post a notice</h2>
            <label class="field"><span>Heading</span><input name="title" autocomplete="off" maxlength="60" [ngModel]="title()" (ngModelChange)="title.set($event)" /><small>A few words, like the top line of a sign.</small></label>
            <label class="field"><span>What to do</span><textarea name="text" rows="3" maxlength="240" [ngModel]="text()" (ngModelChange)="text.set($event)"></textarea></label>
            <label class="check"><input type="checkbox" name="collections" [ngModel]="collections()" (ngModelChange)="collections.set($event)" /><span>Repeat it beside every collection in Sign in</span></label>
            <label class="check"><input type="checkbox" name="vehicle" [ngModel]="vehicle()" (ngModelChange)="vehicle.set($event)" /><span>It is about one vehicle that must not enter without authorisation</span></label>
            @if (vehicle()) {
              <div class="fields">
                <label class="field"><span>Registration</span><input name="registration" autocomplete="off" [ngModel]="registration()" (ngModelChange)="registration.set($event)" /></label>
                <label class="field"><span>Who can authorise it</span><input name="authorisers" autocomplete="off" placeholder="the Site Manager" [ngModel]="authorisers()" (ngModelChange)="authorisers.set($event)" /><small>Give the role, not a person's name.</small></label>
              </div>
            }
            @if (error()) { <p class="note stop" role="alert">{{ error() }}</p> }
            <div><button class="btn primary"><app-icon name="pin" />Post notice</button></div>
          </form>
        } @else {
          <p class="panel muted">Only a supervisor can post a notice or take one down.</p>
        }
      </div>
    </div>
  `,
  styles: `
    .card { display: grid; grid-template-columns: 44px minmax(0, 1fr) auto; gap: 16px; align-items: start; }
    .card h2 { font-size: 19px; }
    .ico { flex: none; display: grid; place-items: center; width: 44px; height: 44px; border-radius: 11px; background: var(--amber-soft); color: var(--amber); }
    .vehicle { border-color: var(--red-line); }
    .vehicle .ico { background: var(--red); color: #fff; }
    .tags { gap: 8px; }
    @media (max-width: 640px) {
      .card { grid-template-columns: 44px minmax(0, 1fr); gap: 12px 14px; }
      .card > .btn { grid-column: 2; justify-self: start; margin-left: -10px; }
      .tags .badge { white-space: normal; text-align: left; }
    }
  `,
})
export class NoticesPage {
  protected readonly store = inject(Store);
  protected readonly notices = computed(() => this.store.records().notices());
  protected readonly title = signal('');
  protected readonly text = signal('');
  protected readonly collections = signal(false);
  protected readonly vehicle = signal(false);
  protected readonly registration = signal('');
  protected readonly authorisers = signal('');
  protected readonly error = signal('');

  protected post() {
    if (this.vehicle() && !this.registration().trim()) return this.error.set('Enter the registration the notice is about.');
    const r = this.store.run((c) =>
      c.postNotice({
        title: this.title(), text: this.text(), collections: this.collections(),
        ...(this.vehicle() ? { registration: this.registration(), authorisers: this.authorisers() } : {}),
      }),
    );
    if (!r.ok) return this.error.set(r.error);
    for (const s of [this.title, this.text, this.registration, this.authorisers, this.error]) s.set('');
    this.collections.set(false);
    this.vehicle.set(false);
    this.store.say('Notice posted');
  }
  protected remove(id: string, title: string) {
    if (!confirm(`Take down "${title}"?`)) return;
    const r = this.store.run((c) => c.removeNotice(id));
    this.store.say(r.ok ? 'Notice taken down' : r.error);
  }
}
