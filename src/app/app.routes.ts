import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { Store } from './store';

const signedIn: CanActivateFn = () => inject(Store).signedIn() || inject(Router).parseUrl('/login');

export const routes: Routes = [
  { path: 'login', title: 'Log in | Gatehouse Assist demo', canActivate: [() => !inject(Store).signedIn() || inject(Router).parseUrl('/')], loadComponent: () => import('./pages/login').then((m) => m.Login) },
  {
    path: '',
    canActivate: [signedIn],
    children: [
      { path: '', title: 'Dashboard | Gatehouse Assist demo', loadComponent: () => import('./pages/dashboard').then((m) => m.Dashboard) },
      { path: 'book-in', title: 'Sign in | Gatehouse Assist demo', loadComponent: () => import('./pages/book-in').then((m) => m.BookIn) },
      { path: 'book-out', title: 'Sign out | Gatehouse Assist demo', loadComponent: () => import('./pages/book-out').then((m) => m.BookOut) },
      { path: 'visit/:id', title: 'Visit | Gatehouse Assist demo', loadComponent: () => import('./pages/visit').then((m) => m.VisitPage) },
      { path: 'pass/:id', title: 'Gate pass | Gatehouse Assist demo', loadComponent: () => import('./pages/pass').then((m) => m.PassPage) },
      { path: 'yard', title: 'Live bays | Gatehouse Assist demo', loadComponent: () => import('./pages/yard').then((m) => m.YardPage) },
      { path: 'records', title: 'Excel and PDF | Gatehouse Assist demo', loadComponent: () => import('./pages/records').then((m) => m.Records) },
      { path: 'plan', title: 'Daily plan | Gatehouse Assist demo', loadComponent: () => import('./pages/plan').then((m) => m.PlanPage) },
      { path: 'bays', title: 'Bay guide | Gatehouse Assist demo', loadComponent: () => import('./pages/bays').then((m) => m.BayGuide) },
      { path: 'notices', title: 'Notices | Gatehouse Assist demo', loadComponent: () => import('./pages/notices').then((m) => m.NoticesPage) },
      { path: 'traffic', title: 'Traffic | Gatehouse Assist demo', loadComponent: () => import('./pages/traffic').then((m) => m.Traffic) },
      { path: 'rulebook', title: 'Rulebook | Gatehouse Assist demo', loadComponent: () => import('./pages/rulebook').then((m) => m.Rulebook) },
      { path: 'shift', title: 'Handover | Gatehouse Assist demo', loadComponent: () => import('./pages/shift').then((m) => m.Shift) },
      { path: 'emergency', title: 'Emergency | Gatehouse Assist demo', loadComponent: () => import('./pages/emergency').then((m) => m.Emergency) },
      { path: 'audit', title: 'Audit | Gatehouse Assist demo', loadComponent: () => import('./pages/audit').then((m) => m.Audit) },
      { path: 'feedback', title: 'Feedback | Gatehouse Assist demo', loadComponent: () => import('./pages/feedback').then((m) => m.Feedback) },
    ],
  },
  { path: '**', redirectTo: '' },
];
