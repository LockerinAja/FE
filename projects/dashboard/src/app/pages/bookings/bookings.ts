import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BookingPreview, PREVIEW_BOOKINGS } from '../../data/preview-data';

type BookingStatusFilter = 'All Status' | BookingPreview['status'];

@Component({
  selector: 'app-bookings',
  imports: [FormsModule],
  templateUrl: './bookings.html',
  styleUrl: './bookings.scss',
})
export class Bookings {
  readonly bookings = PREVIEW_BOOKINGS;
  readonly statusOptions: BookingStatusFilter[] = ['All Status', 'Booked', 'Delivered', 'In use', 'Completed'];
  readonly chartDays = this.createChartDays();
  readonly selectedBooking = { value: null as BookingPreview | null };

  searchTerm = '';
  statusFilter: BookingStatusFilter = 'All Status';
  range: 'Last 7 Days' | 'Last 30 Days' = 'Last 7 Days';

  get filteredBookings(): BookingPreview[] {
    const query = this.searchTerm.trim().toLowerCase();
    return this.bookings.filter((booking) => {
      const matchesStatus = this.statusFilter === 'All Status' || booking.status === this.statusFilter;
      const matchesQuery = !query || `${booking.id} ${booking.lockerId} ${booking.customer}`.toLowerCase().includes(query);
      return matchesStatus && matchesQuery;
    });
  }

  formatDateTime(date: Date): string {
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
    }).format(date);
  }

  formatMoney(value: number): string {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value);
  }

  private createChartDays(): Array<{ label: string; count: number }> {
    const counts = [18, 27, 22, 36, 19, 15, 24];
    return counts.map((count, index) => {
      const date = new Date();
      date.setDate(date.getDate() - (counts.length - index - 1));
      return { count, label: new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(date) };
    });
  }
}
