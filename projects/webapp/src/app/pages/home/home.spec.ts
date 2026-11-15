import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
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

  it('shows the Campus Locker photo and explains when no box is available', async () => {
    const view = fixture.nativeElement as HTMLElement;
    expect(view.querySelector('.home-page__location-image')?.getAttribute('src')).toBe('/binus-photo.jpg');
    expect(view.textContent).toContain('No lockers are available at this location right now.');

    await fixture.componentInstance.bookNow();
    fixture.detectChanges();
    expect(availability).toHaveBeenCalledExactlyOnceWith('campus', 'COOLING', expect.any(String), 120);
    expect(createBooking).not.toHaveBeenCalled();
    expect(view.textContent).toContain('No locker is available for your selected type and duration.');
  });

  it('creates a booking after the availability API reports a free box', async () => {
    availability.mockReturnValue(of({ available: true, freeBoxes: 1 }));
    createBooking.mockReturnValue(of({ booking: { id: 'booking-a' }, pin: '0123456789' }));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    try {
      await fixture.componentInstance.bookNow();
      expect(createBooking).toHaveBeenCalledExactlyOnceWith({ locationId: 'campus', mode: 'COOLING', durationMin: 120 });
      expect(navigate).toHaveBeenCalledExactlyOnceWith(['/booking', 'booking-a']);
    } finally {
      navigate.mockRestore();
      sessionStorage.removeItem('chillpod:locker-pin:booking-a');
    }
  });
});
