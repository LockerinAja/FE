import { Routes } from '@angular/router';

export const routes: Routes = [
    {
        path: '',
        loadComponent: () => import('./pages/welcome/welcome').then((m) => m.Welcome),
        pathMatch: 'full',
    },
    {
        path: 'login',
        loadComponent: () => import('./pages/welcome/welcome').then((m) => m.Welcome),
        data: { login: true },
    },
    {
        path: 'home',
        loadComponent: () => import('./pages/home/home').then((m) => m.Home),
    },
    {
        path: 'booking/:id',
        loadComponent: () => import('./pages/booking/booking').then((m) => m.Booking),
    },
    {
        path: 'booking',
        loadComponent: () => import('./pages/booking/booking').then((m) => m.Booking),
    },
    {
        path: 'reserve',
        redirectTo: 'home',
    },
    {
        path: 'profile',
        loadComponent: () => import('./pages/profile/profile').then((m) => m.Profile),
    },
    {
        path: '**',
        redirectTo: 'home',
    },
];
