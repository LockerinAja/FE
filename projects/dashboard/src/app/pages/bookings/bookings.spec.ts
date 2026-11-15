import { TestBed } from '@angular/core/testing';
import { Observable, of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { BookingPage, PartnerApiService, PartnerStreamEvent } from '../../core/services/partner-api.service';
import { Bookings } from './bookings';

describe('Partner booking history', () => {
  it('clears the loading UI after a response or error and renders the page number as a label', async () => {
    const response = new Subject<BookingPage>();
    const events = new Subject<PartnerStreamEvent>();
    const bookings = vi.fn<() => Observable<BookingPage>>(() => response);
    const week = { bookings: 0, avgDurationMin: 0 };
    TestBed.configureTestingModule({
      imports: [Bookings],
      providers: [{ provide: PartnerApiService, useValue: {
        bookings,
        weeklyComparison: () => of({ thisWeek: week, lastWeek: week }),
        bookingsPerDay: () => of([]),
        partnerEvents$: events,
      } }],
    });
    const fixture = TestBed.createComponent(Bookings);
    const view = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    expect(view.querySelector('.page-heading button')).toBeNull();
    expect(view.textContent).toContain('Loading bookings');

    response.next({ items: [], total: 0, page: 0, size: 20 });
    response.complete();
    await fixture.whenStable();
    expect(view.textContent).not.toContain('Loading bookings');
    const page = view.querySelector('.history-panel__page')!;
    expect(page.tagName).toBe('SPAN');
    expect(page.textContent).toBe('1 / 1');

    bookings.mockReturnValueOnce(throwError(() => new Error('Network unavailable')));
    events.next({ type: 'booking_status', data: {} });
    await fixture.whenStable();
    expect(view.textContent).not.toContain('Loading bookings');
    expect(view.querySelector('[role="alert"]')?.textContent).toContain('Could not load booking data');
  });
});
