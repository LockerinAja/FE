import { Component } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { PREVIEW_BOOKINGS } from '../../data/preview-data';

@Component({
  selector: 'app-earnings',
  imports: [DatePipe, FormsModule],
  templateUrl: './earnings.html',
  styleUrl: './earnings.scss',
})
export class Earnings {
  readonly bookings = PREVIEW_BOOKINGS;
  readonly days = this.createDays();
  readonly periodOptions = ['Last 7 Days', 'Last 30 Days', 'This Year'];
  period = this.periodOptions[0];

  formatMoney(value: number): string {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value);
  }

  private createDays(): Array<{ label: string; amount: number }> {
    const amounts = [195, 220, 250, 310, 280, 335, 390];
    return amounts.map((amount, index) => {
      const date = new Date();
      date.setDate(date.getDate() - (amounts.length - index - 1));
      return { amount, label: new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(date) };
    });
  }
}
