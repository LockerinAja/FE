import { Component, OnDestroy, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { PartnerApiService, PartnerLocation, PartnerOverview } from '../../core/services/partner-api.service';
import { Subscription } from 'rxjs';
import { applyPartnerEventToOverview } from '../../core/services/partner-overview-stream';

@Component({
  selector: 'app-locations',
  imports: [DatePipe, RouterLink],
  templateUrl: './locations.html',
  styleUrl: './locations.scss',
})
export class Locations implements OnInit, OnDestroy {
  overview: PartnerOverview = { locations: [] };
  loading = true;
  errorMessage = '';
  private readonly liveSubscription = new Subscription();

  constructor(private readonly api: PartnerApiService) {}
  ngOnInit(): void {
    this.load();
    this.liveSubscription.add(this.api.partnerEvents$.subscribe((event) => {
      if (event.type === 'reading' || event.type === 'box_status') this.overview = applyPartnerEventToOverview(this.overview, event);
    }));
  }

  ngOnDestroy(): void { this.liveSubscription.unsubscribe(); }

  load(): void {
    this.loading = true;
    this.errorMessage = '';
    this.api.overview().subscribe({
      next: (data) => { this.overview = data; this.loading = false; },
      error: () => { this.errorMessage = 'Location data belum bisa dimuat dari backend. Coba lagi.'; this.loading = false; },
    });
  }

  statusCounts(location: PartnerLocation): { active: number; offline: number; maintenance: number } {
    return {
      active: location.boxes.filter((box) => !['OFFLINE', 'DEACTIVATED', 'MAINTENANCE'].includes(box.status)).length,
      offline: location.boxes.filter((box) => ['OFFLINE', 'DEACTIVATED'].includes(box.status)).length,
      maintenance: location.boxes.filter((box) => box.status === 'MAINTENANCE').length,
    };
  }

  statusCount(location: PartnerLocation, status: string): number {
    return location.boxes.filter((box) => box.status === status).length;
  }
}
