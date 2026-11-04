import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BookingSummary, BookingSummaryData } from '../../components/booking-summary/booking-summary';

@Component({
  selector: 'app-home',
  imports: [BookingSummary, RouterLink],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {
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
}
