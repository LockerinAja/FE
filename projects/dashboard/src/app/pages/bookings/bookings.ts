import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin, Subscription } from 'rxjs';
import { BookingStatus, DayCount, PartnerApiService, PartnerBooking, WeeklyComparison } from '../../core/services/partner-api.service';

type BookingStatusFilter = 'ALL' | BookingStatus;

@Component({
  selector: 'app-bookings',
  imports: [DecimalPipe, FormsModule],
  templateUrl: './bookings.html',
  styleUrl: './bookings.scss',
})
export class Bookings implements OnInit, OnDestroy {
  readonly statusOptions: BookingStatusFilter[] = ['ALL', 'BOOKED', 'IN_USE', 'DELIVERED', 'PICKED_UP', 'OVERDUE', 'COMPLETED', 'CANCELLED'];
  bookings: PartnerBooking[] = [];
  days: DayCount[] = [];
  weekly: WeeklyComparison | null = null;
  total = 0;
  page = 0;
  readonly pageSize = 20;
  loading = true;
  errorMessage = '';
  selectedBooking: PartnerBooking | null = null;

  searchTerm = '';
  statusFilter: BookingStatusFilter = 'ALL';
  range: 'Last 7 Days' | 'Last 30 Days' = 'Last 7 Days';
  private readonly liveSubscription = new Subscription();
  private loadRequest?: Subscription;

  constructor(private readonly api: PartnerApiService, private readonly changeDetector: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.load();
    this.liveSubscription.add(this.api.partnerEvents$.subscribe((event) => {
      if (event.type === 'booking_status') this.load();
    }));
  }

  ngOnDestroy(): void {
    this.loadRequest?.unsubscribe();
    this.liveSubscription.unsubscribe();
  }

  get filteredBookings(): PartnerBooking[] {
    const query = this.searchTerm.trim().toLowerCase();
    return this.bookings.filter((booking) => !query || `${booking.id} ${booking.boxLabel} ${booking.locationName}`.toLowerCase().includes(query));
  }

  get maxDailyBookings(): number { return Math.max(1, ...this.days.map((day) => day.bookings)); }
  get pageCount(): number { return Math.max(1, Math.ceil(this.total / this.pageSize)); }
  get averageDuration(): number { return this.weekly?.thisWeek.avgDurationMin ?? 0; }

  load(): void {
    this.loadRequest?.unsubscribe();
    this.loading = true;
    this.errorMessage = '';
    this.changeDetector.markForCheck();
    const end = new Date();
    const start = new Date(end);
    start.setDate(end.getDate() - (this.range === 'Last 7 Days' ? 6 : 29));
    const status = this.statusFilter === 'ALL' ? undefined : this.statusFilter;
    this.loadRequest = forkJoin({
      page: this.api.bookings(this.page, this.pageSize, status),
      weekly: this.api.weeklyComparison(),
      days: this.api.bookingsPerDay(this.asDate(start), this.asDate(end)),
    }).subscribe({
      next: (result) => {
        this.bookings = result.page.items;
        this.total = result.page.total;
        this.weekly = result.weekly;
        this.days = result.days;
        this.loading = false;
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.errorMessage = 'Could not load booking data. Please try again.';
        this.loading = false;
        this.changeDetector.markForCheck();
      },
    });
  }

  changeStatus(status: BookingStatusFilter): void { this.statusFilter = status; this.page = 0; this.load(); }
  changeRange(range: 'Last 7 Days' | 'Last 30 Days'): void { this.range = range; this.load(); }
  resetFilters(): void { this.searchTerm = ''; this.changeStatus('ALL'); }
  previousPage(): void { if (this.page > 0) { this.page--; this.load(); } }
  nextPage(): void { if (this.page + 1 < this.pageCount) { this.page++; this.load(); } }

  formatDateTime(value: string): string {
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
    }).format(new Date(value));
  }

  statusLabel(status: BookingStatus | string): string {
    return status.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  dayLabel(date: string): string {
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(`${date}T12:00:00`));
  }

  private asDate(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
}
