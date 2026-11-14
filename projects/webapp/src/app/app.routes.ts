import { Routes } from '@angular/router';

export const routes: Routes = [
    {
        path: '',
        redirectTo: 'home',
        pathMatch: 'full',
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
        loadComponent: () => import('./pages/reserve/reserve').then((m) => m.Reserve),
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
