import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Button } from '../../components/button/button';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { BookingDto, BookingMode, LocationDto } from 'shared';

@Component({
  selector: 'app-reserve',
  imports: [Button, RouterLink],
  templateUrl: './reserve.html',
  styleUrl: './reserve.scss',
})
export class Reserve implements OnInit {
  location: LocationDto | null = null;
  mode: BookingMode = 'COOLING';
  durationMin = 120;
  formMessage = '';
  createdBooking: BookingDto | null = null;
  createdBookingPin: string | null = null;
  isLoading = true;
  isCreatingBooking = false;

  constructor(
    private apiService: ApiService,
    private authService: AuthService,
    private changeDetector: ChangeDetectorRef,
  ) {}

  async ngOnInit(): Promise<void> {
    this.isLoading = true;
    this.formMessage = '';

    try {
      await this.authService.ensureSession();
      const locations = await firstValueFrom(this.apiService.getLocations());
      this.location = locations[0] ?? null;
      if (!this.location) this.formMessage = 'The Menara BCA locker is not available right now.';
    } catch (error) {
      console.error('Failed to load the locker location:', error);
      this.location = null;
      this.formMessage = 'Unable to connect to the booking service. Please try again later.';
    } finally {
      this.isLoading = false;
      this.changeDetector.markForCheck();
    }
  }

  decreaseDuration(): void {
    if (this.durationMin > 30) this.durationMin -= 30;
  }

  increaseDuration(): void {
    if (this.durationMin < 360) this.durationMin += 30;
  }

  async bookNow(): Promise<void> {
    if (!this.location || this.isCreatingBooking) return;
    const selectedLocation = this.location;

    this.isCreatingBooking = true;
    this.formMessage = '';

    try {
      await this.authService.ensureSession();
      const start = new Date().toISOString();
      const availability = await firstValueFrom(this.apiService.getLocationAvailability(
        selectedLocation.id,
        this.mode,
        start,
        this.durationMin,
      ));

      if (!availability.available) {
        this.formMessage = 'No locker is available for this mode and duration. Please try a different option.';
        return;
      }

      const response = await firstValueFrom(this.apiService.createBooking({
        locationId: selectedLocation.id,
        mode: this.mode,
        durationMin: this.durationMin,
      }));
      this.createdBooking = response.booking;
      this.createdBookingPin = response.pin;
    } catch (error) {
      console.error('Failed to create booking:', error);

      if (error instanceof HttpErrorResponse && error.status === 409) {
        this.formMessage = 'No locker is available for this mode and duration. Please try a different option.';
      } else if (error instanceof HttpErrorResponse && error.status === 422) {
        this.formMessage = error.error?.detail || 'The booking details are invalid.';
      } else {
        this.formMessage = 'Unable to reach the booking service. Please try again later.';
      }
    } finally {
      this.isCreatingBooking = false;
      this.changeDetector.markForCheck();
    }
  }

  formatDuration(durationMin: number): string {
    const hours = Math.floor(durationMin / 60);
    const minutes = durationMin % 60;
    if (hours && minutes) return `${hours} hr ${minutes} min`;
    if (hours) return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
    return `${minutes} min`;
  }

  formatStart(value: string): string {
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(value));
  }
}
