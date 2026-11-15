import { Component, OnDestroy, OnInit } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { DayCount, PartnerApiService, PartnerBox, PartnerOverview, WeeklyComparison } from '../../core/services/partner-api.service';
import { Subscription } from 'rxjs';
import { applyPartnerEventToOverview } from '../../core/services/partner-overview-stream';

@Component({
  selector: 'app-overview',
  imports: [DatePipe, DecimalPipe, RouterLink],
  templateUrl: './overview.html',
  styleUrl: './overview.scss',
})
export class Overview implements OnInit, OnDestroy {
  loading = true;
  errorMessage = '';
  overview: PartnerOverview = { locations: [] };
  weekly: WeeklyComparison | null = null;
  days: DayCount[] = [];
  private readonly liveSubscription = new Subscription();

  constructor(private readonly api: PartnerApiService) {}
  ngOnInit(): void {
    this.load();
    this.liveSubscription.add(this.api.partnerEvents$.subscribe((event) => {
      if (event.type === 'reading' || event.type === 'box_status') this.overview = applyPartnerEventToOverview(this.overview, event);
      if (event.type === 'booking_status') this.load();
    }));
  }

  ngOnDestroy(): void { this.liveSubscription.unsubscribe(); }

  get boxes(): Array<PartnerBox & { locationName: string }> {
    return this.overview.locations.flatMap((location) => location.boxes.map((box) => ({ ...box, locationName: location.name })));
  }

  get statusCounts(): Array<{ label: string; count: number; tone: string }> {
    const groups = [
      { label: 'In use', status: 'IN_USE', tone: 'blue' },
      { label: 'Booked', status: 'BOOKED', tone: 'purple' },
      { label: 'Available', status: 'AVAILABLE', tone: 'green' },
      { label: 'Maintenance', status: 'MAINTENANCE', tone: 'orange' },
      { label: 'Offline / paused', status: 'OTHER', tone: 'gray' },
    ];
    return groups.map((group) => ({
      label: group.label, tone: group.tone,
      count: group.status === 'OTHER'
        ? this.boxes.filter((box) => ['OFFLINE', 'DEACTIVATED'].includes(box.status)).length
        : this.boxes.filter((box) => box.status === group.status).length,
    }));
  }

  get stats(): Array<{ label: string; value: string; note: string; icon: string; tone: string }> {
    const previous = this.weekly?.lastWeek.bookings ?? 0;
    const current = this.weekly?.thisWeek.bookings ?? 0;
    const delta = previous ? `${current >= previous ? '+' : ''}${current - previous} vs last week` : 'No previous-week baseline';
    return [
      { label: 'Locations', value: String(this.overview.locations.length), note: 'Partner locations from backend', icon: 'location', tone: 'blue' },
      { label: 'Lockers', value: String(this.boxes.length), note: 'Assigned to your partner locations', icon: 'box', tone: 'green' },
      { label: "This week's bookings", value: String(current), note: delta, icon: 'calendar', tone: 'purple' },
      { label: 'Average duration', value: this.weekly ? `${this.weekly.thisWeek.avgDurationMin} min` : '—', note: 'This week, from backend stats', icon: 'clock', tone: 'orange' },
    ];
  }

  get maxDailyBookings(): number { return Math.max(1, ...this.days.map((day) => day.bookings)); }

  load(): void {
    this.loading = true;
    this.errorMessage = '';
    const today = new Date();
    const from = new Date(today);
    from.setDate(today.getDate() - 6);
    forkJoin({
      overview: this.api.overview(),
      weekly: this.api.weeklyComparison(),
      days: this.api.bookingsPerDay(this.asDate(from), this.asDate(today)),
    }).subscribe({
      next: (result) => { this.overview = result.overview; this.weekly = result.weekly; this.days = result.days; this.loading = false; },
      error: () => { this.errorMessage = 'Data dashboard belum bisa dimuat dari backend. Periksa koneksi lalu coba lagi.'; this.loading = false; },
    });
  }

  statusLabel(status: string): string {
    return status.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  dayLabel(date: string): string {
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(`${date}T12:00:00`));
  }

  private asDate(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
}
