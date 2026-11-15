import { Component, computed, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { getLocationPhoto } from '../../core/location-photo';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { Button } from '../../components/button/button';
import { BookingMode, LocationDto } from 'shared';

@Component({
  selector: 'app-home',
  imports: [Button, FormsModule],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home implements OnInit {
  readonly location = signal<LocationDto | null>(null);
  readonly locationPhoto = computed(() => {
    const location = this.location();
    return location ? getLocationPhoto(location.name) : null;
  });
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
    } catch (error) {
      console.error('Failed to load home booking data:', error);
      this.loadError.set(this.apiErrorMessage(error));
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
        this.formMessage.set('No locker is available for your selected type and duration. Check again later.');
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
      this.formMessage.set(this.apiErrorMessage(error, true));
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

  private apiErrorMessage(error: unknown, creatingBooking = false): string {
    if (!(error instanceof HttpErrorResponse)) {
      return creatingBooking
        ? 'Unable to complete the booking. Please try again.'
        : 'Unable to check your bookings right now. Please try again.';
    }

    if (error.status === 0) {
      return 'Could not reach the booking service. Check the API connection and try again.';
    }
    if (error.status === 401) {
      return 'Your session could not be verified. Sign in again, then retry.';
    }
    if (error.status === 403) {
      return 'This account is not allowed to make customer bookings.';
    }
    if (error.status === 404) {
      return 'This locker location is no longer available. Refresh the page and try again.';
    }
    if (error.status === 409) {
      return 'No locker is available for this type and duration. Try the other locker type or try again later.';
    }
    if (error.status === 422) {
      return error.error?.detail || 'The booking details were rejected by the booking service.';
    }
    if (error.status >= 500) {
      return 'The booking service could not complete this request. Try again later.';
    }

    return creatingBooking
      ? 'Unable to complete the booking. Please try again.'
      : 'Unable to check your bookings right now. Please try again.';
  }
}
