import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../../app.routes';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { Welcome } from './welcome';

@Component({ template: '' })
class HomeStub {}

describe('Customer welcome', () => {
  const getSession = vi.fn<() => Promise<{ user: { is_anonymous: boolean } } | null>>();
  const getAnonymousAccessToken = vi.fn(async () => 'guest-token');
  const signIn = vi.fn(async () => undefined);
  const mergeGuestBookings = vi.fn();

  beforeEach(() => {
    getSession.mockReset().mockResolvedValue(null);
    mergeGuestBookings.mockReset().mockReturnValue(of({ moved: 1 }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes.map((route) => route.path === 'home' ? { path: 'home', component: HomeStub } : route)),
        { provide: AuthService, useValue: { getSession, getAnonymousAccessToken, signIn, currentUser$: of(null) } },
        { provide: ApiService, useValue: { mergeGuestBookings } },
      ],
    });
  });

  it.each(['/', '/login'])('takes a signed-in account from %s to Home', async (url) => {
    getSession.mockResolvedValue({ user: { is_anonymous: false } });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url, HomeStub);
    expect(TestBed.inject(Router).url).toBe('/home');
  });

  it('keeps welcome and sign-in available to a guest session', async () => {
    getSession.mockResolvedValue({ user: { is_anonymous: true } });
    const harness = await RouterTestingHarness.create();
    const welcome = await harness.navigateByUrl('/', Welcome);
    expect(welcome.isLoginPage).toBe(false);
    const login = await harness.navigateByUrl('/login', Welcome);
    expect(login.isLoginPage).toBe(true);
    expect(TestBed.inject(Router).url).toBe('/login');
  });

  it('routes Book a locker to sign-in and offers the explicit guest flow', async () => {
    const harness = await RouterTestingHarness.create('/');
    expect(harness.routeNativeElement?.querySelector('a')?.getAttribute('href')).toBe('/login');
    await harness.navigateByUrl('/login', Welcome);
    const guest = [...harness.routeNativeElement!.querySelectorAll('a')]
      .find((link) => link.textContent?.trim() === 'Continue as guest');
    expect(guest?.getAttribute('href')).toBe('/home');
    expect(harness.routeNativeElement?.textContent).not.toContain('Back to welcome');
    expect(harness.routeNativeElement?.querySelector('header a')?.getAttribute('href')).toBe('/');
    expect(harness.routeNativeElement?.querySelector('header .brand--compact')).toBeNull();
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
