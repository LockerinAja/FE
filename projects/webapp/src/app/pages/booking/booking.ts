import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { BookingSummary, BookingSummaryData } from '../../components/booking-summary/booking-summary';
import { Button } from '../../components/button/button';
import { CourierPinCard } from '../../components/courier-pin-card/courier-pin-card';
import { ApiService } from '../../core/services/api.service';
import { BookingDto } from 'shared';

@Component({
  selector: 'app-booking',
  imports: [BookingSummary, Button, CourierPinCard],
  templateUrl: './booking.html',
  styleUrl: './booking.scss',
})
export class Booking implements OnInit {
  helpOpen = false;
  actionMessage = '';
  booking: BookingSummaryData | null = null;
  courierPin: string | null = null;
  bookingData: BookingDto | null = null;
  isLoading = true;

  constructor(
    private apiService: ApiService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  ngOnInit() {
    // Get booking ID from route params
    const bookingId = this.route.snapshot.paramMap.get('id');
    
    if (!bookingId) {
      this.router.navigate(['/profile']);
      return;
    }

    // Load booking from API
    this.apiService.getBooking(bookingId).subscribe({
      next: (booking) => {
        this.bookingData = booking;
        this.isLoading = false;
        
        // Transform API data to BookingSummaryData format
        this.booking = {
          status: this.formatBookingStatus(booking.status),
          locationName: booking.locationName || 'Unknown Location',
          locationAddress: booking.locationAddress || '',
          details: [
            { label: 'Locker Number', value: booking.boxNumber || 'N/A', tone: 'blue' },
            { label: 'Duration', value: this.formatDuration(booking.durationMin) },
            { label: 'Booking Time', value: this.formatDateTime(booking.start) },
            { label: 'Pick Up Deadline', value: this.formatDateTime(booking.end), tone: 'orange' },
          ],
        };

        // Check if delivery PIN was generated
        if (booking.deliveryPinGenerated) {
          // Note: PIN is not returned by API for security, only shown once
          this.courierPin = null;
        }
      },
      error: (error) => {
        console.error('Failed to load booking:', error);
        this.isLoading = false;
        this.actionMessage = 'Failed to load booking details.';
        
        // Fallback to mock data for preview
        this.booking = {
          status: 'Active Booking',
          locationName: 'Menara BCA',
          locationAddress: 'Jl. MH Thamrin No. 1, RT.1/RW.5',
          details: [
            { label: 'Locker Number', value: '002', tone: 'blue' },
            { label: 'Duration', value: '2 Hours' },
            { label: 'Booking Time', value: '19 Oct 2026, 10:24 AM' },
            { label: 'Pick Up Deadline', value: '19 Oct 2026, 12:24 PM', tone: 'orange' },
          ],
        };
      }
    });
  }

  async generateDeliveryPin(): Promise<void> {
    if (!this.bookingData) return;

    this.apiService.generateDeliveryPin(this.bookingData.id).subscribe({
      next: (response) => {
        this.courierPin = response.pin;
        this.actionMessage = 'Delivery PIN generated successfully.';
      },
      error: (error) => {
        console.error('Failed to generate delivery PIN:', error);
        this.actionMessage = 'Failed to generate delivery PIN.';
      }
    });
  }

  async copyPin(): Promise<void> {
    if (!this.courierPin) return;

    try {
      await navigator.clipboard.writeText(this.courierPin);
      this.actionMessage = 'Courier PIN copied to clipboard.';
    } catch {
      this.actionMessage = 'Unable to copy the PIN on this device.';
    }
  }

  async sharePin(): Promise<void> {
    if (!this.courierPin) return;

    if (navigator.share) {
      try {
        await navigator.share({ title: 'ChillPod Courier PIN', text: `Courier PIN: ${this.courierPin}` });
        this.actionMessage = 'Courier PIN shared.';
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
      },
      error: (error) => {
        console.error('Failed to unlock box:', error);
        
        if (error.status === 409) {
          this.actionMessage = 'Device is offline. Please try again later.';
        } else {
          this.actionMessage = 'Failed to unlock locker. Please try again.';
        }
      }
    });
  }

  private formatBookingStatus(status: string): string {
    const statusMap: Record<string, string> = {
      'BOOKED': 'Booked',
      'IN_USE': 'In Use',
      'DELIVERED': 'Delivered',
      'PICKED_UP': 'Picked Up',
      'OVERDUE': 'Overdue',
      'COMPLETED': 'Completed',
      'CANCELLED': 'Cancelled'
    };
    return statusMap[status] || status;
  }

  private formatDuration(minutes: number): string {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours && mins) return `${hours} Hours ${mins} Minutes`;
    if (hours) return `${hours} ${hours === 1 ? 'Hour' : 'Hours'}`;
    return `${mins} Minutes`;
  }

  private formatDateTime(isoString: string): string {
    const date = new Date(isoString);
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  }
}
