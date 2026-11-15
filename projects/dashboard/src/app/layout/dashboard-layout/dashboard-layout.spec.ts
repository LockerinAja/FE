import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { EMPTY, of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { routes } from '../../app.routes';
import { PartnerApiService } from '../../core/services/partner-api.service';
import { PartnerAuthService } from '../../core/services/partner-auth.service';

describe('Partner dashboard navigation', () => {
  it('shows the API-backed pages and redirects the old Earnings and Support links', async () => {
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

    const harness = await RouterTestingHarness.create('/dashboard/earnings');
    const router = TestBed.inject(Router);
    expect(router.url).toBe('/dashboard/bookings');

    await harness.navigateByUrl('/dashboard/support');
    expect(router.url).toBe('/dashboard/overview');
    const view = harness.routeNativeElement!;
    const links = [...view.querySelectorAll('.sidebar__nav a')].map((link) => link.textContent?.trim());
    expect(links).toEqual(['Overview', 'My Lockers', 'Bookings', 'Locations']);
    expect(view.textContent).not.toContain('Need more lockers?');
  });
});
