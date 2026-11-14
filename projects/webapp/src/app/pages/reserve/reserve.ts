import { Component, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Button } from '../../components/button/button';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { BookingDto, LocationDto } from 'shared';

type BookingMode = 'NORMAL' | 'COOLING';

interface BookingPreview {
  location: LocationDto;
  mode: BookingMode;
  durationMin: number;
  start: Date;
}

@Component({
  selector: 'app-reserve',
  imports: [Button, FormsModule, RouterLink],
  templateUrl: './reserve.html',
  styleUrl: './reserve.scss',
})
export class Reserve implements OnInit {
  readonly durations = [30, 60, 90, 120, 180, 240, 300, 360];
  readonly minimumStart = this.toLocalInputValue(new Date());
  readonly maximumStart = this.toLocalInputValue(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));

  locations: LocationDto[] = [];
  location = '';
  mode: BookingMode = 'NORMAL';
  durationMin = 120;
  startMode: 'now' | 'scheduled' = 'now';
  scheduledStart = '';
  preview: BookingPreview | null = null;
  formMessage = '';
  createdBooking: BookingDto | null = null;
  createdBookingPin: string | null = null;
  isLoading = false;
  isCheckingAvailability = false;
  isCreatingBooking = false;

  get selectedLocationAddress(): string {
    return this.locations.find(item => item.id === this.location)?.address ?? '';
  }

  constructor(
    private apiService: ApiService,
    private authService: AuthService
  ) {}

  async ngOnInit(): Promise<void> {
    this.isLoading = true;
    this.formMessage = '';

    try {
      await this.authService.ensureSession();
      this.locations = await firstValueFrom(this.apiService.getLocations());
      this.location = this.locations[0]?.id ?? '';
      if (!this.locations.length) {
        this.formMessage = 'There are no locker locations available right now.';
      }
    } catch (error) {
      console.error('Failed to load locations:', error);
      this.locations = [];
      this.location = '';
      this.formMessage = 'Unable to connect to the booking service. Please try again later.';
    } finally {
      this.isLoading = false;
    }
  }

  async reviewBooking(): Promise<void> {
    this.formMessage = '';

    if (!this.location) {
      this.formMessage = 'Choose an available locker location.';
      return;
    }
    if (this.startMode === 'scheduled' && !this.scheduledStart) {
      this.formMessage = 'Choose a start time for your booking.';
      return;
    }

    const start = this.startMode === 'now' ? new Date() : new Date(this.scheduledStart);
    if (Number.isNaN(start.getTime()) || start.getTime() < Date.now() - 60_000) {
      this.formMessage = 'Choose a future start time.';
      return;
    }
    if (start.getTime() > Date.now() + 30 * 24 * 60 * 60 * 1000) {
      this.formMessage = 'Bookings can be scheduled up to 30 days ahead.';
      return;
    }

    const selectedLocation = this.locations.find(loc => loc.id === this.location);
    if (!selectedLocation) {
      this.formMessage = 'That locker location is no longer available. Reload the page and try again.';
      return;
    }

    this.isCheckingAvailability = true;
    try {
      await this.authService.ensureSession();
      const availability = await firstValueFrom(this.apiService.getLocationAvailability(
        selectedLocation.id,
        this.mode,
        start.toISOString(),
        Number(this.durationMin),
      ));

      if (!availability.available) {
        this.formMessage = 'No locker is available for that time. Choose a different start time or duration.';
        return;
      }

      this.preview = {
        location: selectedLocation,
        mode: this.mode,
        durationMin: Number(this.durationMin),
        start,
      };
    } catch (error) {
      console.error('Failed to check locker availability:', error);
      this.formMessage = 'Unable to check availability. Please try again later.';
    } finally {
      this.isCheckingAvailability = false;
    }
  }

  async confirmBooking(): Promise<void> {
    if (!this.preview || this.isCreatingBooking) return;

    this.isCreatingBooking = true;
    this.formMessage = '';

    const request = {
      locationId: this.location,
      mode: this.mode,
      durationMin: this.preview.durationMin,
      ...(this.startMode === 'scheduled' && { start: this.preview.start.toISOString() })
    };

    try {
      await this.authService.ensureSession();
      const response = await firstValueFrom(this.apiService.createBooking(request));
      this.createdBooking = response.booking;
      this.createdBookingPin = response.pin;
      this.preview = null;
    } catch (error) {
      console.error('Failed to create booking:', error);

      if (error instanceof HttpErrorResponse && error.status === 409) {
        this.formMessage = 'No locker is available for that time. Choose a different start time or duration.';
      } else if (error instanceof HttpErrorResponse && error.status === 422) {
        this.formMessage = error.error?.detail || 'The booking details are invalid.';
      } else {
        this.formMessage = 'Unable to create the booking. Please try again later.';
      }
    } finally {
      this.isCreatingBooking = false;
    }
  }

  formatStart(value: Date | string): string {
    const date = value instanceof Date ? value : new Date(value);
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  }

  formatDuration(durationMin: number): string {
    const hours = Math.floor(durationMin / 60);
    const minutes = durationMin % 60;
    if (hours && minutes) return `${hours} Hours ${minutes} Minutes`;
    if (hours) return `${hours} ${hours === 1 ? 'Hour' : 'Hours'}`;
    return `${minutes} Minutes`;
  }

  private toLocalInputValue(date: Date): string {
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
    return localDate.toISOString().slice(0, 16);
  }
}
