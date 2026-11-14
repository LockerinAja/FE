import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { BookingSummary, BookingSummaryData } from '../../components/booking-summary/booking-summary';
import { Button } from '../../components/button/button';
import { CourierPinCard } from '../../components/courier-pin-card/courier-pin-card';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { BookingDto } from 'shared';

@Component({
  selector: 'app-booking',
  imports: [CommonModule, RouterLink, BookingSummary, Button, CourierPinCard],
  templateUrl: './booking.html',
  styleUrl: './booking.scss',
})
export class Booking implements OnInit {
  helpOpen = false;
  actionMessage = '';
  loadError = '';
  noBooking = false;
  booking: BookingSummaryData | null = null;
  courierPin: string | null = null;
  bookingData: BookingDto | null = null;
  isLoading = true;

  constructor(
    private apiService: ApiService,
    private authService: AuthService,
    private changeDetector: ChangeDetectorRef,
    private route: ActivatedRoute,
  ) {}

  async ngOnInit(): Promise<void> {
    this.isLoading = true;
    this.noBooking = false;
    this.loadError = '';

    try {
      await this.authService.ensureSession();
      const bookingId = this.route.snapshot.paramMap.get('id');
      let booking: BookingDto | null = null;

      if (bookingId) {
        booking = await firstValueFrom(this.apiService.getBooking(bookingId));
      } else {
        const active = await firstValueFrom(this.apiService.getMyBookings('active'));
        const upcoming = active.length
          ? []
          : await firstValueFrom(this.apiService.getMyBookings('upcoming'));
        booking = active[0] ?? upcoming[0] ?? null;
      }

      if (booking) {
        this.setBooking(booking);
      } else {
        this.noBooking = true;
      }
    } catch (error) {
      console.error('Failed to load booking:', error);
      this.loadError = error instanceof HttpErrorResponse && error.status === 0
        ? 'The booking service could not be reached. Check your connection and try again.'
        : 'Unable to load booking details right now. Please try again.';
    } finally {
      this.isLoading = false;
      this.changeDetector.markForCheck();
    }
  }

  async generateDeliveryPin(): Promise<void> {
    if (!this.bookingData) return;

    this.apiService.generateDeliveryPin(this.bookingData.id).subscribe({
      next: (response) => {
        this.courierPin = response.pin;
        this.actionMessage = 'Delivery PIN generated successfully.';
        this.changeDetector.markForCheck();
      },
      error: (error) => {
        console.error('Failed to generate delivery PIN:', error);
        this.actionMessage = 'Failed to generate delivery PIN.';
        this.changeDetector.markForCheck();
      }
    });
  }

  async copyPin(): Promise<void> {
    if (!this.courierPin) return;

    try {
      await navigator.clipboard.writeText(this.courierPin);
      this.actionMessage = 'Courier PIN copied to clipboard.';
      this.changeDetector.markForCheck();
    } catch {
      this.actionMessage = 'Unable to copy the PIN on this device.';
      this.changeDetector.markForCheck();
    }
  }

  async sharePin(): Promise<void> {
    if (!this.courierPin) return;

    if (navigator.share) {
      try {
        await navigator.share({ title: 'ChillPod Courier PIN', text: `Courier PIN: ${this.courierPin}` });
        this.actionMessage = 'Courier PIN shared.';
        this.changeDetector.markForCheck();
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }

    await this.copyPin();
  }

  openLocker(): void {
    if (!this.bookingData) return;

    this.apiService.unlockBox(this.bookingData.id).subscribe({
      next: (response) => {
        this.actionMessage = `Unlock command sent (ID: ${response.commandId}). The locker will open shortly.`;
        this.changeDetector.markForCheck();
      },
      error: (error) => {
        console.error('Failed to unlock box:', error);
        this.actionMessage = error.status === 409
          ? 'Device is offline. Please try again later.'
          : 'Failed to unlock locker. Please try again.';
        this.changeDetector.markForCheck();
      }
    });
  }

  private setBooking(booking: BookingDto): void {
    this.bookingData = booking;
    this.booking = {
      status: this.formatBookingStatus(booking.status),
      locationName: booking.locationName,
      locationAddress: '',
      coverImageUrl: booking.locationName.toLowerCase().includes('menara bca')
        ? '/menara-bca.jpeg'
        : null,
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

  private formatDateTime(isoString: string): string {
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(isoString));
  }
}
