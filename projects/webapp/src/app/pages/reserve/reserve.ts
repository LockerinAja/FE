import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Button } from '../../components/button/button';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { LocationDto } from 'shared';

type BookingMode = 'NORMAL' | 'COOLING';

interface BookingPreview {
  location: string;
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
  createdBookingPin: string | null = null;
  isLoading = false;

  constructor(
    private apiService: ApiService,
    private authService: AuthService
  ) {}

  async ngOnInit() {
    // Auto sign-in anonymous if not authenticated
    if (!this.authService.isAuthenticated()) {
      try {
        await this.authService.signInAnonymously();
      } catch (error) {
        console.error('Failed to sign in anonymously:', error);
        this.formMessage = 'Failed to initialize session. Please refresh the page.';
        return;
      }
    }

    // Load locations from backend
    this.apiService.getLocations().subscribe({
      next: (locations) => {
        this.locations = locations;
        if (locations.length > 0) {
          this.location = locations[0].id;
        }
      },
      error: (error) => {
        console.error('Failed to load locations:', error);
        // Fallback to mock data
        this.locations = [{
          id: 'menara-bca-preview',
          name: 'Menara BCA',
          address: 'Grand Indonesia, Thamrin, Jakarta'
        } as LocationDto];
        this.location = this.locations[0].id;
      }
    });
  }

  reviewBooking(): void {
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
    this.formMessage = '';
    this.preview = {
      location: selectedLocation?.name || 'Unknown Location',
      mode: this.mode,
      durationMin: Number(this.durationMin),
      start,
    };
  }

  async confirmBooking(): Promise<void> {
    if (!this.preview) return;

    this.isLoading = true;
    this.formMessage = '';

    const request = {
      locationId: this.location,
      mode: this.mode,
      durationMin: this.preview.durationMin,
      ...(this.startMode === 'scheduled' && { start: this.preview.start.toISOString() })
    };

    this.apiService.createBooking(request).subscribe({
      next: (response) => {
        this.isLoading = false;
        this.createdBookingPin = response.pin;
        // Show success message and PIN
        this.formMessage = `Booking created! Your PIN is: ${response.pin}`;
      },
      error: (error) => {
        this.isLoading = false;
        console.error('Failed to create booking:', error);
        
        // Handle specific error codes from backend
        if (error.status === 409) {
          this.formMessage = 'No available box for this time slot. Please try a different time.';
        } else if (error.status === 422) {
          this.formMessage = error.error?.detail || 'Invalid booking request.';
        } else {
          this.formMessage = 'Failed to create booking. Please try again.';
        }
      }
    });
  }

  formatStart(date: Date): string {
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
