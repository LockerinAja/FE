import { Component, Input } from '@angular/core';

export interface BookingSummaryDetail {
  label: string;
  value: string;
  tone?: 'default' | 'blue' | 'orange';
}

export interface BookingSummaryData {
  status: string;
  locationName: string;
  locationAddress: string;
  coverImageUrl?: string | null;
  details: BookingSummaryDetail[];
}

@Component({
  selector: 'app-booking-summary',
  templateUrl: './booking-summary.html',
  styleUrl: './booking-summary.scss',
})
export class BookingSummary {
  @Input({ required: true }) booking!: BookingSummaryData;
}
