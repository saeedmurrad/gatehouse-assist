import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

bootstrapApplication(App, appConfig).catch((err) => console.error(err));

// Makes the demo installable and able to open offline. Everything still works without it.
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
