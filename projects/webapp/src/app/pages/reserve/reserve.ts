import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Button } from '../../components/button/button';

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
export class Reserve {
  readonly durations = [30, 60, 90, 120, 180, 240, 300, 360];
  readonly minimumStart = this.toLocalInputValue(new Date());
  readonly maximumStart = this.toLocalInputValue(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));

  location = 'menara-bca-preview';
  mode: BookingMode = 'NORMAL';
  durationMin = 120;
  startMode: 'now' | 'scheduled' = 'now';
  scheduledStart = '';
  preview: BookingPreview | null = null;
  formMessage = '';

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

    this.formMessage = '';
    this.preview = {
      location: 'Menara BCA',
      mode: this.mode,
      durationMin: Number(this.durationMin),
      start,
    };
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
