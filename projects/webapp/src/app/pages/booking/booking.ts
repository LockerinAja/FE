import { Component } from '@angular/core';
import { BookingSummary, BookingSummaryData } from '../../components/booking-summary/booking-summary';
import { Button } from '../../components/button/button';
import { CourierPinCard } from '../../components/courier-pin-card/courier-pin-card';

@Component({
  selector: 'app-booking',
  imports: [BookingSummary, Button, CourierPinCard],
  templateUrl: './booking.html',
  styleUrl: './booking.scss',
})
export class Booking {
  helpOpen = false;
  actionMessage = '';

  readonly booking: BookingSummaryData = {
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

  readonly courierPin = '638 270';

  async copyPin(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.courierPin);
      this.actionMessage = 'Courier PIN copied to clipboard.';
    } catch {
      this.actionMessage = 'Unable to copy the PIN on this device.';
    }
  }

  async sharePin(): Promise<void> {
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
    this.actionMessage = 'Locker control is unavailable in this preview.';
  }
}
