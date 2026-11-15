import { Component, OnInit } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { PartnerApiService, DayCount, WeeklyComparison } from '../../core/services/partner-api.service';

@Component({
  selector: 'app-earnings',
  imports: [DecimalPipe, FormsModule],
  templateUrl: './earnings.html',
  styleUrl: './earnings.scss',
})
export class Earnings implements OnInit {
  days: DayCount[] = [];
  weekly: WeeklyComparison | null = null;
  period: 'Last 7 Days' | 'Last 30 Days' = 'Last 7 Days';
  loading = true;
  errorMessage = '';

  constructor(private readonly api: PartnerApiService) {}
  ngOnInit(): void { this.load(); }

  get maxDailyBookings(): number { return Math.max(1, ...this.days.map((day) => day.bookings)); }

  load(): void {
    this.loading = true;
    this.errorMessage = '';
    const end = new Date();
    const start = new Date(end);
    start.setDate(end.getDate() - (this.period === 'Last 7 Days' ? 6 : 29));
    this.api.weeklyComparison().subscribe({
      next: (weekly) => { this.weekly = weekly; this.loadDays(start, end); },
      error: () => { this.errorMessage = 'Backend stats belum bisa dimuat. Coba lagi.'; this.loading = false; },
    });
  }

  setPeriod(period: 'Last 7 Days' | 'Last 30 Days'): void { this.period = period; this.load(); }

  dayLabel(date: string): string {
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(`${date}T12:00:00`));
  }

  private loadDays(start: Date, end: Date): void {
    this.api.bookingsPerDay(this.asDate(start), this.asDate(end)).subscribe({
      next: (days) => { this.days = days; this.loading = false; },
      error: () => { this.errorMessage = 'Daily booking stats belum bisa dimuat. Coba lagi.'; this.loading = false; },
    });
  }

  private asDate(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
}
