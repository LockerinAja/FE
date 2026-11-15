import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { forkJoin, Subscription } from 'rxjs';
import { BoxStatus, DayCount, PartnerApiService, PartnerBox, PartnerOverview, WeeklyComparison } from '../../core/services/partner-api.service';
import { applyPartnerEventToOverview } from '../../core/services/partner-overview-stream';

const LOCKER_STATUSES: ReadonlyArray<{ label: string; status: BoxStatus; color: string }> = [
  { label: 'Available', status: 'AVAILABLE', color: '#3fc58d' },
  { label: 'Booked', status: 'BOOKED', color: '#a57aff' },
  { label: 'In use', status: 'IN_USE', color: '#1687ff' },
  { label: 'Maintenance', status: 'MAINTENANCE', color: '#ffb447' },
  { label: 'Offline', status: 'OFFLINE', color: '#b5c2d0' },
  { label: 'Deactivated', status: 'DEACTIVATED', color: '#65778b' },
];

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
  private loadRequest?: Subscription;

  constructor(private readonly api: PartnerApiService, private readonly changeDetector: ChangeDetectorRef) {}
  ngOnInit(): void {
    this.load();
    this.liveSubscription.add(this.api.partnerEvents$.subscribe((event) => {
      if (event.type === 'reading' || event.type === 'box_status') {
        this.overview = applyPartnerEventToOverview(this.overview, event);
        this.changeDetector.markForCheck();
      }
      if (event.type === 'booking_status') this.load();
    }));
  }

  ngOnDestroy(): void {
    this.loadRequest?.unsubscribe();
    this.liveSubscription.unsubscribe();
  }

  get boxes(): Array<PartnerBox & { locationName: string }> {
    return this.overview.locations.flatMap((location) => location.boxes.map((box) => ({ ...box, locationName: location.name })));
  }

  get statusChart() {
    const boxes = this.boxes;
    const total = boxes.length;
    const counts = LOCKER_STATUSES.map((group) => ({
      ...group,
      count: boxes.filter((box) => box.status === group.status).length,
    }));
    const nonEmpty = counts.filter(({ count }) => count > 0);
    if (nonEmpty.length < 2) return { total, counts, background: nonEmpty[0]?.color ?? '#e9eef5' };

    let counted = 0;
    const segments = nonEmpty.map(({ count, color }) => {
      const start = counted * 100 / total;
      counted += count;
      return `${color} ${start}% ${counted * 100 / total}%`;
    });
    return { total, counts, background: `conic-gradient(${segments.join(', ')})` };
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
    this.loadRequest?.unsubscribe();
    this.loading = true;
    this.errorMessage = '';
    this.changeDetector.markForCheck();
    const today = new Date();
    const from = new Date(today);
    from.setDate(today.getDate() - 6);
    this.loadRequest = forkJoin({
      overview: this.api.overview(),
      weekly: this.api.weeklyComparison(),
      days: this.api.bookingsPerDay(this.asDate(from), this.asDate(today)),
    }).subscribe({
      next: (result) => {
        this.overview = result.overview;
        this.weekly = result.weekly;
        this.days = result.days;
        this.loading = false;
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.errorMessage = 'Could not load dashboard data. Please try again.';
        this.loading = false;
        this.changeDetector.markForCheck();
      },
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
