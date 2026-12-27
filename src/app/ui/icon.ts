import { Component, computed, inject, input } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { ICONS, IconName } from './icons';

@Component({
  selector: 'app-icon',
  template: '',
  host: { class: 'icon', 'aria-hidden': 'true', '[innerHTML]': 'svg()' },
})
export class Icon {
  readonly name = input.required<string>();
  readonly size = input(18);
  private readonly sanitizer = inject(DomSanitizer);
  // The shapes are fixed strings shipped with the app, never anything a person typed.
  protected readonly svg = computed(() =>
    this.sanitizer.bypassSecurityTrustHtml(
      `<svg width="${this.size()}" height="${this.size()}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[this.name() as IconName] ?? ''}</svg>`,
    ),
  );
}
