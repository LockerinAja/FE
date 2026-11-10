import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BookingSummary, BookingSummaryData } from '../../components/booking-summary/booking-summary';
import { ProfileStore } from '../../services/profile-store';

type LockerType = 'cooling' | 'normal';

@Component({
  selector: 'app-home',
  imports: [BookingSummary, RouterLink],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {
  readonly profileStore = inject(ProfileStore);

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

  lockerType: LockerType = 'cooling';
  durationHours = 2;

  increment(): void {
    if (this.durationHours < 6) this.durationHours++;
  }

  decrement(): void {
    if (this.durationHours > 1) this.durationHours--;
  }

  bookNow(): void {
    console.log('Book Now:', { type: this.lockerType, duration: this.durationHours });
  }
}
