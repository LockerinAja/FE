import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { PartnerApiService, PartnerBox, PartnerLocation, PartnerOverview, ReadingEvent } from '../../core/services/partner-api.service';
import { Subscription } from 'rxjs';
import { applyPartnerEventToOverview } from '../../core/services/partner-overview-stream';

type LockerAction = 'unlock' | 'reset' | 'deactivate' | 'activate' | 'maintenance' | 'cooler-off' | 'deactivate-all';
type LockerStatusFilter = 'ALL' | PartnerBox['status'];

@Component({
  selector: 'app-lockers',
  imports: [FormsModule, RouterLink],
  templateUrl: './lockers.html',
  styleUrl: './lockers.scss',
})
export class Lockers implements OnInit, OnDestroy {
  overview: PartnerOverview = { locations: [] };
  selectedLocationId = '';
  selectedLocker: PartnerBox | null = null;
  readonly statusOptions: LockerStatusFilter[] = ['ALL', 'AVAILABLE', 'BOOKED', 'IN_USE', 'OFFLINE', 'DEACTIVATED', 'MAINTENANCE'];
  selectedStatus: LockerStatusFilter = 'ALL';
  searchTerm = '';
  loading = true;
  commandPending = false;
  errorMessage = '';
  actionMessage = '';
  pendingAction: LockerAction | null = null;
  private readonly liveSubscription = new Subscription();

  constructor(private readonly api: PartnerApiService) {}
  ngOnInit(): void {
    this.load();
    this.liveSubscription.add(this.api.partnerEvents$.subscribe((event) => {
      if (event.type === 'reading' || event.type === 'box_status') {
        this.overview = applyPartnerEventToOverview(this.overview, event);
        this.selectedLocker = this.lockers.find((locker) => locker.id === this.selectedLocker?.id) ?? this.selectedLocker;
      }
    }));
  }

  ngOnDestroy(): void { this.liveSubscription.unsubscribe(); }

  get selectedLocation(): PartnerLocation | null {
    return this.overview.locations.find((location) => location.id === this.selectedLocationId) ?? null;
  }

  get lockers(): PartnerBox[] { return this.selectedLocation?.boxes ?? []; }

  get filteredLockers(): PartnerBox[] {
    const query = this.searchTerm.trim().toLowerCase();
    return this.lockers.filter((locker) => {
      const statusMatches = this.selectedStatus === 'ALL' || locker.status === this.selectedStatus;
      const textMatches = !query || `${locker.id} ${locker.label} ${locker.currentBookingId ?? ''}`.toLowerCase().includes(query);
      return statusMatches && textMatches;
    });
  }

  load(): void {
    this.loading = true;
    this.errorMessage = '';
    this.api.overview().subscribe({
      next: (data) => {
        this.overview = data;
        if (!data.locations.some((location) => location.id === this.selectedLocationId)) this.selectedLocationId = data.locations[0]?.id ?? '';
        if (!this.lockers.some((locker) => locker.id === this.selectedLocker?.id)) this.selectedLocker = this.lockers[0] ?? null;
        this.loading = false;
      },
      error: () => { this.errorMessage = 'Locker data belum bisa dimuat dari backend. Periksa koneksi lalu coba lagi.'; this.loading = false; },
    });
  }

  chooseLocation(locationId: string): void {
    this.selectedLocationId = locationId;
    this.selectedLocker = this.lockers[0] ?? null;
    this.actionMessage = '';
  }

  selectLocker(locker: PartnerBox): void { this.selectedLocker = locker; this.actionMessage = ''; }

  requestAction(action: LockerAction): void {
    this.pendingAction = action;
    this.actionMessage = '';
  }

  get actionLabel(): string {
    switch (this.pendingAction) {
      case 'unlock': return 'Force unlock';
      case 'reset': return 'Reset locker';
      case 'deactivate': return 'Deactivate locker';
      case 'activate': return 'Activate locker';
      case 'maintenance': return this.selectedLocker?.status === 'MAINTENANCE' ? 'Clear maintenance' : 'Set maintenance';
      case 'cooler-off': return 'Turn cooler off';
      case 'deactivate-all': return 'Deactivate all lockers';
      default: return '';
    }
  }

  confirmAction(): void {
    if (!this.pendingAction) return;
    const action = this.pendingAction;
    const locker = this.selectedLocker;
    const location = this.selectedLocation;
    if ((action !== 'deactivate-all' && !locker) || (action === 'deactivate-all' && !location)) return;

    let request: Observable<unknown>;
    if (action === 'deactivate-all') request = this.api.deactivateAll(location!.id);
    else if (action === 'unlock') request = this.api.unlock(locker!.id);
    else if (action === 'reset') request = this.api.reset(locker!.id);
    else if (action === 'deactivate') request = this.api.deactivate(locker!.id);
    else if (action === 'activate') request = this.api.activate(locker!.id);
    else if (action === 'maintenance') request = this.api.setMaintenance(locker!.id, locker!.status !== 'MAINTENANCE');
    else request = this.api.coolerOff(locker!.id);

    this.commandPending = true;
    this.pendingAction = null;
    request.subscribe({
      next: () => {
        this.actionMessage = `${this.actionLabelFor(action)} command accepted by backend. The device status will update after it reports back.`;
        this.commandPending = false;
        this.load();
      },
      error: (error: { status?: number }) => {
        this.actionMessage = error.status === 409
          ? 'The device is offline and cannot accept this command right now.'
          : error.status === 403
            ? 'This account does not have permission to control this locker.'
            : 'The command was not accepted. Check the device connection and try again.';
        this.commandPending = false;
      },
    });
  }

  statusLabel(status: string): string {
    return status.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  formatDate(value: string | null | undefined): string {
    if (!value) return '—';
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value));
  }

  temperatureLabel(reading: ReadingEvent | null, emptyLabel = 'No reading'): string {
    return reading?.temperatureC == null ? emptyLabel : `${reading.temperatureC}°C`;
  }

  humidityLabel(reading: ReadingEvent | null): string {
    return reading?.humidityPct == null ? 'No reading' : `${reading.humidityPct}%`;
  }

  private actionLabelFor(action: LockerAction): string {
    return action === 'deactivate-all' ? 'Bulk deactivation' : this.actionLabelText(action);
  }

  private actionLabelText(action: LockerAction): string {
    const labels: Record<LockerAction, string> = {
      unlock: 'Unlock', reset: 'Reset', deactivate: 'Deactivate', activate: 'Activate',
      maintenance: 'Maintenance', 'cooler-off': 'Cooler off', 'deactivate-all': 'Bulk deactivation',
    };
    return labels[action];
  }
}
