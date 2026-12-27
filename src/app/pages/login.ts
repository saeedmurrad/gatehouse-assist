import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Store } from '../store';

@Component({
  imports: [FormsModule],
  template: `
    <form class="login panel stack" (ngSubmit)="submit()">
      <div class="stack tight">
        <h1>Gatehouse Assist</h1>
        <p class="muted">Book vehicles in and out, with the right instructions on screen.</p>
      </div>
      <label class="field"><span>Username</span>
        <input name="username" autocomplete="username" autocapitalize="none" [(ngModel)]="username" />
      </label>
      <label class="field"><span>Password</span>
        <input name="password" type="password" autocomplete="current-password" [(ngModel)]="password" />
      </label>
      @if (wrong()) { <p class="note stop" role="alert">That username or password is not right. Try again.</p> }
      <button class="btn primary">Log in</button>
    </form>
  `,
})
export class Login {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  protected username = '';
  protected password = '';
  protected readonly wrong = signal(false);

  protected submit() {
    if (this.store.login(this.username, this.password)) this.router.navigateByUrl('/');
    else this.wrong.set(true);
  }
}
