import { Component, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { BookingSummary, BookingSummaryData } from '../../components/booking-summary/booking-summary';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { BookingDto } from 'shared';

@Component({
  selector: 'app-home',
  imports: [BookingSummary, RouterLink],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home implements OnInit {
  readonly booking = signal<BookingSummaryData | null>(null);
  readonly bookingId = signal<string | null>(null);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  constructor(
    private apiService: ApiService,
    private authService: AuthService,
  ) {}

  async ngOnInit(): Promise<void> {
    await this.loadBooking();
  }

  async loadBooking(): Promise<void> {
    this.isLoading.set(true);
    this.loadError.set('');

    try {
      await this.authService.ensureSession();
      const active = await firstValueFrom(this.apiService.getMyBookings('active'));
      const booking = active[0] ?? (await firstValueFrom(this.apiService.getMyBookings('upcoming')))[0] ?? null;

      if (booking) {
        this.bookingId.set(booking.id);
        this.booking.set(this.toSummary(booking));
      } else {
        this.bookingId.set(null);
        this.booking.set(null);
      }
    } catch (error) {
      console.error('Failed to load current booking:', error);
      this.booking.set(null);
      this.bookingId.set(null);
      this.loadError.set(error instanceof HttpErrorResponse && error.status === 0
        ? 'The booking service could not be reached. Check your connection and try again.'
        : 'Unable to load your booking right now. Please try again.');
    } finally {
      this.isLoading.set(false);
    }
  }

  private toSummary(booking: BookingDto): BookingSummaryData {
    return {
      status: this.formatBookingStatus(booking.status),
      locationName: booking.locationName,
      locationAddress: '',
      details: [
        { label: 'Locker Number', value: booking.boxLabel, tone: 'blue' },
        { label: 'Duration', value: this.formatDuration(booking.durationMin) },
        { label: 'Booking Time', value: this.formatDateTime(booking.startTime) },
        { label: 'Pick Up Deadline', value: this.formatDateTime(booking.endTime), tone: 'orange' },
      ],
    };
  }

  private formatBookingStatus(status: string): string {
    const labels: Record<string, string> = {
      BOOKED: 'Booked',
      IN_USE: 'In Use',
      DELIVERED: 'Delivered',
      PICKED_UP: 'Picked Up',
      OVERDUE: 'Overdue',
      COMPLETED: 'Completed',
      CANCELLED: 'Cancelled',
    };
    return labels[status] ?? status;
  }

  private formatDuration(minutes: number): string {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours && mins) return `${hours} Hours ${mins} Minutes`;
    if (hours) return `${hours} ${hours === 1 ? 'Hour' : 'Hours'}`;
    return `${mins} Minutes`;
  }

  private formatDateTime(value: string): string {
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
