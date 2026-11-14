import { Component, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { Button } from '../../components/button/button';
import { BookingMode, LocationDto } from 'shared';

@Component({
  selector: 'app-home',
  imports: [Button],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home implements OnInit {
  readonly location = signal<LocationDto | null>(null);
  readonly mode = signal<BookingMode>('COOLING');
  readonly durationMin = signal(120);
  readonly isLoading = signal(true);
  readonly isCreatingBooking = signal(false);
  readonly loadError = signal('');
  readonly formMessage = signal('');

  constructor(
    private readonly apiService: ApiService,
    private readonly authService: AuthService,
    private readonly router: Router,
  ) {}

  async ngOnInit(): Promise<void> {
    await this.loadHome();
  }

  async loadHome(): Promise<void> {
    this.isLoading.set(true);
    this.loadError.set('');
    this.formMessage.set('');

    try {
      await this.authService.ensureSession();
      const active = await firstValueFrom(this.apiService.getMyBookings('active'));
      const booking = active[0] ?? (await firstValueFrom(this.apiService.getMyBookings('upcoming')))[0] ?? null;

      if (booking) {
        await this.router.navigate(['/booking', booking.id], { replaceUrl: true });
        return;
      }

      const locations = await firstValueFrom(this.apiService.getLocations());
      this.location.set(locations[0] ?? null);
      if (!this.location()) {
        this.formMessage.set('The Menara BCA locker is not available right now.');
      }
    } catch (error) {
      console.error('Failed to load home booking data:', error);
      this.loadError.set(error instanceof HttpErrorResponse && error.status === 0
        ? 'Could not reach the booking service. Check the API connection and try again.'
        : 'Unable to check your bookings right now. Please try again.');
    } finally {
      this.isLoading.set(false);
    }
  }

  setMode(mode: BookingMode): void {
    this.mode.set(mode);
    this.formMessage.set('');
  }

  changeDuration(minutes: number): void {
    this.durationMin.update((current) => Math.min(360, Math.max(30, current + minutes)));
    this.formMessage.set('');
  }

  async bookNow(): Promise<void> {
    const location = this.location();
    if (!location || this.isCreatingBooking()) return;

    this.isCreatingBooking.set(true);
    this.formMessage.set('');

    try {
      await this.authService.ensureSession();
      const start = new Date().toISOString();
      const mode = this.mode();
      const durationMin = this.durationMin();
      const availability = await firstValueFrom(this.apiService.getLocationAvailability(
        location.id,
        mode,
        start,
        durationMin,
      ));

      if (!availability.available) {
        this.formMessage.set('No locker is available for this type and duration. Please try another option.');
        return;
      }

      const response = await firstValueFrom(this.apiService.createBooking({
        locationId: location.id,
        mode,
        durationMin,
      }));
      this.saveLockerPin(response.booking.id, response.pin);
      await this.router.navigate(['/booking', response.booking.id]);
    } catch (error) {
      console.error('Failed to create booking:', error);
      if (error instanceof HttpErrorResponse && error.status === 409) {
        this.formMessage.set('No locker is available for this type and duration. Please try another option.');
      } else if (error instanceof HttpErrorResponse && error.status === 422) {
        this.formMessage.set(error.error?.detail || 'The booking details are invalid.');
      } else {
        this.formMessage.set('Unable to complete the booking. Check the API connection and try again.');
      }
    } finally {
      this.isCreatingBooking.set(false);
    }
  }

  formatDuration(minutes: number): string {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours && mins) return `${hours} hr ${mins} min`;
    if (hours) return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
    return `${mins} min`;
  }

  private saveLockerPin(bookingId: string, pin: string): void {
    try {
      sessionStorage.setItem(this.pinStorageKey(bookingId), pin);
    } catch (error) {
      console.warn('Could not keep the locker PIN for this browser session:', error);
    }
  }

  private pinStorageKey(bookingId: string): string {
    return `chillpod:locker-pin:${bookingId}`;
  }
}
