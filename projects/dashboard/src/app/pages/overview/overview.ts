import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PREVIEW_ACTIVITY, PREVIEW_BOOKINGS, PREVIEW_LOCKERS } from '../../data/preview-data';

interface ChartDay {
  label: string;
  bookings: number;
  revenue: number;
}

@Component({
  selector: 'app-overview',
  imports: [RouterLink],
  templateUrl: './overview.html',
  styleUrl: './overview.scss',
})
export class Overview {
  readonly lockers = PREVIEW_LOCKERS;
  readonly bookings = PREVIEW_BOOKINGS.slice(0, 5);
  readonly activity = PREVIEW_ACTIVITY;
  readonly chartDays: ChartDay[] = this.createChartDays();

  readonly stats = [
    { label: 'Total Lockers', value: '12', change: '+2', note: '10 active · 2 maintenance', icon: 'box', tone: 'blue' },
    { label: "Today's Bookings", value: '28', change: '+12%', note: 'vs. yesterday (25)', icon: 'calendar', tone: 'green' },
    { label: "Today's Revenue", value: 'Rp 280.000', change: '+18%', note: 'vs. yesterday (Rp 235.000)', icon: 'wallet', tone: 'purple' },
    { label: 'Occupancy Rate', value: '78%', change: '+10%', note: '28 of 36 slots in use', icon: 'users', tone: 'orange' },
  ];

  readonly lockerStatuses = [
    { label: 'In use', count: 4, tone: 'blue' },
    { label: 'Available', count: 5, tone: 'green' },
    { label: 'Booked', count: 1, tone: 'purple' },
    { label: 'Maintenance', count: 1, tone: 'orange' },
    { label: 'Offline', count: 1, tone: 'gray' },
  ];

  readonly currency = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  });

  formatMoney(value: number): string {
    return this.currency.format(value);
  }

  private createChartDays(): ChartDay[] {
    const values = [
      { bookings: 18, revenue: 190 },
      { bookings: 22, revenue: 210 },
      { bookings: 21, revenue: 235 },
      { bookings: 29, revenue: 275 },
      { bookings: 26, revenue: 285 },
      { bookings: 30, revenue: 315 },
      { bookings: 36, revenue: 365 },
    ];

    return values.map((value, index) => {
      const date = new Date();
      date.setDate(date.getDate() - (values.length - index - 1));
      return {
        ...value,
        label: new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(date),
      };
    });
  }
}
