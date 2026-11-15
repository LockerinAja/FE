import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { Welcome } from './welcome';

@Component({ template: '' })
class HomeStub {}

describe('Customer welcome', () => {
  const getAnonymousAccessToken = vi.fn(async () => 'guest-token');
  const signIn = vi.fn(async () => undefined);
  const mergeGuestBookings = vi.fn();

  beforeEach(() => {
    mergeGuestBookings.mockReset().mockReturnValue(of({ moved: 1 }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: '', component: Welcome },
          { path: 'login', component: Welcome, data: { login: true } },
          { path: 'home', component: HomeStub },
        ]),
        { provide: AuthService, useValue: { getAnonymousAccessToken, signIn, currentUser$: of(null) } },
        { provide: ApiService, useValue: { mergeGuestBookings } },
      ],
    });
  });

  it('routes Book a locker to sign-in and offers the explicit guest flow', async () => {
    const harness = await RouterTestingHarness.create('/');
    expect(harness.routeNativeElement?.querySelector('a')?.getAttribute('href')).toBe('/login');
    await harness.navigateByUrl('/login', Welcome);
    const guest = [...harness.routeNativeElement!.querySelectorAll('a')]
      .find((link) => link.textContent?.trim() === 'Continue as guest');
    expect(guest?.getAttribute('href')).toBe('/home');
  });

  it('continues to Home after a failed automatic guest merge', async () => {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/login', Welcome);
    const router = TestBed.inject(Router);
    mergeGuestBookings.mockReturnValue(throwError(() => new Error('Sync unavailable')));
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      await component.submit();
      expect(mergeGuestBookings).toHaveBeenCalledExactlyOnceWith('guest-token');
      expect(router.url).toBe('/home');
      expect(router.lastSuccessfulNavigation()?.extras.state?.['guestBookingSyncFailed']).toBe(true);
    } finally {
      log.mockRestore();
    }
  });
});
