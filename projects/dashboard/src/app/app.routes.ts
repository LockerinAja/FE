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
      { path: '', pathMatch: 'full', redirectTo: 'overview' },
      { path: 'overview', loadComponent: () => import('./pages/overview/overview').then((m) => m.Overview) },
      { path: 'lockers', loadComponent: () => import('./pages/lockers/lockers').then((m) => m.Lockers) },
      { path: 'bookings', loadComponent: () => import('./pages/bookings/bookings').then((m) => m.Bookings) },
      { path: 'earnings', loadComponent: () => import('./pages/earnings/earnings').then((m) => m.Earnings) },
      { path: 'locations', loadComponent: () => import('./pages/locations/locations').then((m) => m.Locations) },
      { path: 'support', loadComponent: () => import('./pages/support/support').then((m) => m.Support) },
    ],
  },
  { path: '**', redirectTo: 'dashboard/overview' },
];
