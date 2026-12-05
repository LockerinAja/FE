import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, Subject } from 'rxjs';
import { LocationDto } from 'shared';
import { vi } from 'vitest';

import { Home } from './home';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';

describe('Home', () => {
  let fixture: ComponentFixture<Home>;
  const location = { id: 'campus', name: 'Campus Locker', address: 'Campus', freeNow: 0 };
  const availability = vi.fn();
  const createBooking = vi.fn();

  beforeEach(async () => {
    vi.resetAllMocks();
    availability.mockReturnValue(of({ available: false, freeBoxes: 0 }));
    await TestBed.configureTestingModule({
      imports: [Home],
      providers: [
        provideRouter([]),
        { provide: ApiService, useValue: {
          getMyBookings: () => of([]),
          getLocations: () => of([location]),
          getLocationAvailability: availability,
          getCalendarAvailability: () => of({ online: true, slots: [] }),
          createBooking,
        } },
        { provide: AuthService, useValue: { ensureSession: () => Promise.resolve() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.location()).toEqual(location));
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('opens the calendar from the date field and can return to starting now', () => {
    const view = fixture.nativeElement as HTMLElement;
    const field = view.querySelector<HTMLInputElement>('input[aria-label="Choose date and time"]')!;
    expect(view.querySelector('app-schedule-calendar')).toBeNull();
    field.click();
    fixture.detectChanges();
    expect(view.querySelector('app-schedule-calendar')).not.toBeNull();
    fixture.componentInstance.scheduledStart = '2099-01-01T10:00';
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const startNow = [...view.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Start now')!;
    startNow.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.scheduledStart).toBe('');
    expect(field.value).toBe('Start now');
    expect(view.querySelector('app-schedule-calendar')).toBeNull();
  });

  it('shows the loading overlay until the location request finishes', async () => {
    const locations = new Subject<LocationDto[]>();
    vi.spyOn(TestBed.inject(ApiService), 'getLocations').mockReturnValue(locations);
    const loading = fixture.componentInstance.loadHome();
    const view = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();

    expect(view.querySelector('app-loading-overlay [role="status"]')?.textContent).toContain('Checking your bookings');
    expect(view.querySelector('form')).toBeNull();
    await vi.waitFor(() => expect(locations.observed).toBe(true));
    locations.next([]);
    await loading;
    fixture.detectChanges();

    expect(view.querySelector('app-loading-overlay')).toBeNull();
    expect(view.textContent).toContain('No locker locations are available right now.');
  });

  it('shows the Campus Locker photo and explains when no box is available', async () => {
    const view = fixture.nativeElement as HTMLElement;
    expect(view.querySelector('.home-page__location-image')?.getAttribute('src')).toBe('/binus-photo.jpg');
    expect(view.textContent).toContain('No lockers are available at this location right now.');

    await fixture.componentInstance.bookNow();
    fixture.detectChanges();
    expect(availability).toHaveBeenCalledExactlyOnceWith('campus', 'COOLING', expect.any(String), 120);
    expect(createBooking).not.toHaveBeenCalled();
    expect(view.textContent).toContain('No locker is available for the selected time, type and duration.');
  });

  it('creates a booking after the availability API reports a free box', async () => {
    availability.mockReturnValue(of({ available: true, freeBoxes: 1 }));
    createBooking.mockReturnValue(of({ booking: { id: 'booking-a' }, pin: '0123456789' }));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    try {
      await fixture.componentInstance.bookNow();
      expect(createBooking).toHaveBeenCalledExactlyOnceWith({ locationId: 'campus', mode: 'COOLING', durationMin: 120 });
      expect(navigate).toHaveBeenCalledExactlyOnceWith(['/booking', 'booking-a'], {
        info: { booking: { id: 'booking-a' }, pin: '0123456789' },
      });
      expect(sessionStorage.getItem('chillpod:locker-pin:booking-a')).toBeNull();
    } finally {
      navigate.mockRestore();
      sessionStorage.removeItem('chillpod:locker-pin:booking-a');
    }
  });
  it('checks and creates a future booking using the same selected local time', async () => {
    availability.mockReturnValue(of({ available: true, freeBoxes: 1 }));
    createBooking.mockReturnValue(of({ booking: { id: 'booking-future' }, pin: '0123456789' }));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const future = new Date(Date.now() + 4 * 60 * 60_000);
    const local = new Date(future.getTime() - future.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
    fixture.componentInstance.scheduledStart = local;
    await fixture.componentInstance.bookNow();
    const expected = new Date(local).toISOString();
    expect(availability).toHaveBeenCalledExactlyOnceWith('campus', 'COOLING', expected, 120);
    expect(createBooking).toHaveBeenCalledExactlyOnceWith({ locationId: 'campus', mode: 'COOLING', durationMin: 120, start: expected });
    expect(navigate).toHaveBeenCalledOnce();
    navigate.mockRestore();
  });

  it('rejects a schedule in the past before checking availability', async () => {
    fixture.componentInstance.scheduledStart = '2000-01-01T10:00';
    await fixture.componentInstance.bookNow();
    expect(availability).not.toHaveBeenCalled();
    expect(createBooking).not.toHaveBeenCalled();
    expect(fixture.componentInstance.formMessage()).toContain('future');
  });

});
