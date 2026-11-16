import { TestBed } from '@angular/core/testing';
import { Observable, of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { BookingPage, PartnerApiService, PartnerStreamEvent } from '../../core/services/partner-api.service';
import { Bookings } from './bookings';

describe('Partner booking history', () => {
  it.each([
    { start: '2026-10-18', months: ['October', 'November'], spans: [14, 16], starts: [14] },
    { start: '2027-01-31', months: ['January', 'February', 'March'], spans: [1, 28, 1], starts: [1, 29] },
  ])('groups 30 calendar days starting $start by month', ({ start, months, spans, starts }) => {
    const days = Array.from({ length: 30 }, (_, index) => ({
      date: new Date(Date.parse(start) + index * 86_400_000).toISOString().slice(0, 10),
      bookings: index % 4,
    }));
    const week = { bookings: 0, avgDurationMin: 0 };
    TestBed.configureTestingModule({
      imports: [Bookings],
      providers: [{ provide: PartnerApiService, useValue: {
        bookings: () => of({ items: [], total: 0 }),
        weeklyComparison: () => of({ thisWeek: week, lastWeek: week }),
        bookingsPerDay: () => of(days),
        partnerEvents$: new Subject(),
      } }],
    });
    const fixture = TestBed.createComponent(Bookings);
    const view = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    expect(view.querySelector('.booking-chart__months')).toBeNull();

    fixture.componentInstance.changeRange('Last 30 Days');
    fixture.detectChanges();

    const labels = [...view.querySelectorAll<HTMLElement>('.booking-chart__months > span')];
    expect(labels.map((label) => label.title)).toEqual(months);
    expect(labels.map((label) => label.style.gridColumn)).toEqual(spans.map((span) => `span ${span}`));
    const columns = [...view.querySelectorAll('.booking-chart__column')];
    expect(columns.map((column) => column.textContent?.trim())).toEqual(days.map(({ date }) => String(+date.slice(8))));
    expect(columns.flatMap((column, index) => column.classList.contains('booking-chart__column--month-start') ? [index] : [])).toEqual(starts);
  });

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
