import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { PartnerApiService, PartnerOverview, PartnerStreamEvent } from '../../core/services/partner-api.service';
import { Overview } from './overview';

describe('Overview locker chart', () => {
  it('renders backend proportions and updates them on a box status event', async () => {
    const response = new Subject<PartnerOverview>();
    const events = new Subject<PartnerStreamEvent>();
    const week = { bookings: 0, avgDurationMin: 0 };
    TestBed.configureTestingModule({
      imports: [Overview],
      providers: [
        provideRouter([]),
        { provide: PartnerApiService, useValue: {
          overview: () => response,
          weeklyComparison: () => of({ thisWeek: week, lastWeek: week }),
          bookingsPerDay: () => of([]),
          partnerEvents$: events,
        } },
      ],
    });
    const fixture = TestBed.createComponent(Overview);
    const view = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    expect(view.querySelector('.page-heading button')).toBeNull();
    expect(view.querySelector('.dashboard-loading')?.textContent).toContain('Loading partner data');
    expect(view.querySelector('.donut-chart')).toBeNull();

    response.next({ locations: [{
      id: 'campus', name: 'Campus Locker', address: '', latencyMs: null, latencyTs: null,
      boxes: [
        { id: 'box-a', label: 'Box 1', hasCooler: true, status: 'AVAILABLE', currentBookingId: null, reading: null },
        { id: 'box-b', label: 'Box 2', hasCooler: true, status: 'OFFLINE', currentBookingId: null, reading: null },
      ],
    }] });
    response.complete();
    await fixture.whenStable();

    const chart = view.querySelector<HTMLElement>('.donut-chart')!;
    expect(view.querySelector('.dashboard-loading')).toBeNull();
    expect(chart.getAttribute('aria-label')).toBe('2 lockers total');
    expect(chart.style.background).toContain('50%');

    events.next({ type: 'box_status', data: { locationId: 'campus', boxId: 'box-a', status: 'OFFLINE' } });
    await fixture.whenStable();
    expect(view.querySelector('.status-legend li:nth-child(5) strong')?.textContent).toBe('2');
    expect(chart.style.background).toBe('rgb(181, 194, 208)');
  });
});
