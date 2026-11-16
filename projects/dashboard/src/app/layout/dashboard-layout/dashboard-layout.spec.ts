import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { EMPTY, of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { routes } from '../../app.routes';
import { PartnerApiService } from '../../core/services/partner-api.service';
import { PartnerAuthService } from '../../core/services/partner-auth.service';

describe('Partner dashboard navigation', () => {
  it('shows two tabs and redirects old routes to the matching tab', async () => {
    const week = { bookings: 0, avgDurationMin: 0 };
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: PartnerAuthService, useValue: { getAccessToken: async () => 'test-token', user$: of(null) } },
        { provide: PartnerApiService, useValue: {
          me: () => of({ role: 'partner' }),
          overview: () => of({ locations: [] }),
          weeklyComparison: () => of({ thisWeek: week, lastWeek: week }),
          bookingsPerDay: () => of([]),
          bookings: () => of({ items: [], total: 0 }),
          partnerStreamStatus$: of('connected'),
          partnerEvents$: EMPTY,
          partnerStream: () => EMPTY,
        } },
      ],
    });

    const harness = await RouterTestingHarness.create('/dashboard');
    const router = TestBed.inject(Router);
    expect(router.url).toBe('/dashboard/lockers');

    const view = harness.routeNativeElement!;
    const links = [...view.querySelectorAll('.sidebar__nav a')].map((link) => link.textContent?.trim());
    expect(links).toEqual(['My Lockers', 'Bookings']);
    expect(view.querySelector('.sidebar__nav [aria-current="page"]')?.textContent?.trim()).toBe('My Lockers');

    for (const path of ['overview', 'locations', 'support']) {
      await harness.navigateByUrl(`/dashboard/${path}`);
      expect(router.url).toBe('/dashboard/lockers');
    }

    await harness.navigateByUrl('/dashboard/earnings');
    expect(router.url).toBe('/dashboard/bookings');
    expect(view.querySelector('.sidebar__nav [aria-current="page"]')?.textContent?.trim()).toBe('Bookings');
  });
});
