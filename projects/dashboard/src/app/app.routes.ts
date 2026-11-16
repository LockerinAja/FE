import { Routes } from '@angular/router';
import { partnerGuard } from './core/guards/partner.guard';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./pages/welcome/welcome').then((m) => m.Welcome) },
  { path: 'login', loadComponent: () => import('./pages/login/login').then((m) => m.PartnerLogin) },
  {
    path: 'dashboard',
    canActivate: [partnerGuard],
    loadComponent: () => import('./layout/dashboard-layout/dashboard-layout').then((m) => m.DashboardLayout),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'lockers' },
      { path: 'lockers', loadComponent: () => import('./pages/lockers/lockers').then((m) => m.Lockers) },
      { path: 'bookings', loadComponent: () => import('./pages/bookings/bookings').then((m) => m.Bookings) },
      { path: 'overview', pathMatch: 'full', redirectTo: 'lockers' },
      { path: 'locations', pathMatch: 'full', redirectTo: 'lockers' },
      { path: 'earnings', pathMatch: 'full', redirectTo: 'bookings' },
      { path: 'support', pathMatch: 'full', redirectTo: 'lockers' },
    ],
  },
  { path: '**', redirectTo: 'dashboard/lockers' },
];
