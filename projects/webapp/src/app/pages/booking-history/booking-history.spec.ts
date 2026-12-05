import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { BookingHistory } from './booking-history';

describe('Booking history', () => {
  let fixture: ComponentFixture<BookingHistory>;
  const getMyBookings = vi.fn();
  beforeEach(async () => {
    getMyBookings.mockReset();
    getMyBookings.mockReturnValue(of([{
      id: 'past-a', locationName: 'Campus Locker', boxLabel: 'Box 1', mode: 'COOLING', status: 'COMPLETED',
      startTime: '2026-11-01T03:00:00Z', endTime: '2026-11-01T05:00:00Z',
    }]));
    await TestBed.configureTestingModule({ imports: [BookingHistory], providers: [
      provideRouter([]),
      { provide: AuthService, useValue: { ensureSession: () => Promise.resolve() } },
      { provide: ApiService, useValue: { getMyBookings } },
    ] }).compileComponents();
    fixture = TestBed.createComponent(BookingHistory);
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.loading()).toBe(false));
    fixture.detectChanges();
  });

  it('loads the customer past scope and links to the booking detail', () => {
    expect(getMyBookings).toHaveBeenCalledExactlyOnceWith('past');
    expect(fixture.nativeElement.textContent).toContain('Campus Locker');
    expect(fixture.nativeElement.querySelector('a')?.getAttribute('href')).toBe('/booking/past-a');
  });

  it('shows an error when history cannot be loaded', async () => {
    getMyBookings.mockReturnValue(throwError(() => new Error('offline')));
    await fixture.componentInstance.load();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Could not load booking history');
  });
});
