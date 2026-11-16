import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin, Observable, of, Subscription, switchMap } from 'rxjs';
import { BookingDto, BookingStatusEvent, BoxStatusEvent, commandFailureMessage, CommandOutcome, waitForCommand } from 'shared';
import { AcceptedCommand, AcceptedCommands, PartnerApiService, PartnerBox, PartnerLocation, PartnerOverview, ReadingEvent } from '../../core/services/partner-api.service';
import { applyPartnerEventToOverview } from '../../core/services/partner-overview-stream';

type LockerAction = 'unlock' | 'reset' | 'deactivate' | 'activate' | 'maintenance-on' | 'maintenance-off' | 'cooler-off' | 'deactivate-all';
type LockerStatusFilter = 'ALL' | PartnerBox['status'];

@Component({
  selector: 'app-lockers',
  imports: [FormsModule],
  templateUrl: './lockers.html',
  styleUrl: './lockers.scss',
})
export class Lockers implements OnInit, OnDestroy {
  overview: PartnerOverview = { locations: [] };
  selectedLocationId = '';
  selectedLocker: PartnerBox | null = null;
  readonly lockerStatuses: PartnerBox['status'][] = ['AVAILABLE', 'BOOKED', 'IN_USE', 'OFFLINE', 'MAINTENANCE', 'DEACTIVATED'];
  selectedStatus: LockerStatusFilter = 'ALL';
  searchTerm = '';
  loading = true;
  commandPending = false;
  errorMessage = '';
  actionMessage = '';
  pendingAction: LockerAction | null = null;
  currentBooking: BookingDto | null = null;
  bookingLoading = false;
  bookingError = false;
  private readonly liveSubscription = new Subscription();
  private overviewRequest?: Subscription;
  private bookingRequest?: Subscription;

  constructor(private readonly api: PartnerApiService, private readonly changeDetector: ChangeDetectorRef) {}
  ngOnInit(): void {
    this.load();
    this.liveSubscription.add(this.api.partnerEvents$.subscribe((event) => {
      if (event.type === 'reading' || event.type === 'box_status') {
        this.overview = applyPartnerEventToOverview(this.overview, event);
        this.selectedLocker = this.lockers.find((locker) => locker.id === this.selectedLocker?.id) ?? this.selectedLocker;
        this.changeDetector.markForCheck();
      }
      if (event.type === 'box_status' || event.type === 'booking_status') {
        const { boxId } = event.data as BoxStatusEvent | BookingStatusEvent;
        if (boxId === this.selectedLocker?.id) this.loadBoxBooking();
      }
    }));
  }

  ngOnDestroy(): void {
    this.overviewRequest?.unsubscribe();
    this.bookingRequest?.unsubscribe();
    this.liveSubscription.unsubscribe();
  }

  get selectedLocation(): PartnerLocation | null {
    return this.overview.locations.find((location) => location.id === this.selectedLocationId) ?? null;
  }

  get lockers(): PartnerBox[] { return this.selectedLocation?.boxes ?? []; }

  get statusCounts(): Record<PartnerBox['status'], number> {
    const counts = { AVAILABLE: 0, BOOKED: 0, IN_USE: 0, OFFLINE: 0, MAINTENANCE: 0, DEACTIVATED: 0 };
    for (const locker of this.lockers) counts[locker.status]++;
    return counts;
  }

  get filteredLockers(): PartnerBox[] {
    const query = this.searchTerm.trim().toLowerCase();
    return this.lockers.filter((locker) => {
      const statusMatches = this.selectedStatus === 'ALL' || locker.status === this.selectedStatus;
      const textMatches = !query || `${locker.id} ${locker.label} ${locker.currentBookingId ?? ''}`.toLowerCase().includes(query);
      return statusMatches && textMatches;
    });
  }

  load(): void {
    this.overviewRequest?.unsubscribe();
    this.loading = true;
    this.errorMessage = '';
    this.overviewRequest = this.api.overview().subscribe({
      next: (data) => {
        const selectedId = this.selectedLocker?.id;
        this.overview = data;
        if (!data.locations.some((location) => location.id === this.selectedLocationId)) this.selectedLocationId = data.locations[0]?.id ?? '';
        this.setSelectedLocker(this.lockers.find((locker) => locker.id === selectedId) ?? this.lockers[0] ?? null);
        this.loading = false;
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.errorMessage = 'Could not load locker data. Check your connection and try again.';
        this.loading = false;
        this.changeDetector.markForCheck();
      },
    });
  }

  chooseLocation(locationId: string): void {
    this.selectedLocationId = locationId;
    this.selectedStatus = 'ALL';
    this.searchTerm = '';
    this.setSelectedLocker(this.lockers[0] ?? null);
  }

  selectLocker(locker: PartnerBox): void {
    this.setSelectedLocker(locker);
  }

  private setSelectedLocker(locker: PartnerBox | null): void {
    if (this.selectedLocker?.id !== locker?.id) this.currentBooking = null;
    this.selectedLocker = locker;
    this.loadBoxBooking();
  }

  loadBoxBooking(): void {
    this.bookingRequest?.unsubscribe();
    this.bookingError = false;
    this.bookingLoading = !!this.selectedLocker;
    if (!this.selectedLocker) return;
    this.bookingRequest = this.api.boxBooking(this.selectedLocker.id).subscribe({
      next: (booking) => {
        this.currentBooking = booking;
        this.bookingLoading = false;
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.bookingError = true;
        this.bookingLoading = false;
        this.changeDetector.markForCheck();
      },
    });
  }

  requestAction(action: LockerAction): void {
    if (this.commandPending) return;
    this.pendingAction = action;
    this.actionMessage = '';
  }

  get actionLabel(): string {
    switch (this.pendingAction) {
      case 'unlock': return 'Force unlock';
      case 'reset': return 'Reset locker';
      case 'deactivate': return 'Deactivate locker';
      case 'activate': return 'Activate locker';
      case 'maintenance-on': return 'Set maintenance';
      case 'maintenance-off': return 'Clear maintenance';
      case 'cooler-off': return 'Turn cooler off';
      case 'deactivate-all': return 'Deactivate all lockers';
      default: return '';
    }
  }

  confirmAction(): void {
    if (!this.pendingAction || this.commandPending) return;
    const action = this.pendingAction;
    const locker = this.selectedLocker;
    const location = this.selectedLocation;
    if ((action !== 'deactivate-all' && !locker) || (action === 'deactivate-all' && !location)) return;

    let request: Observable<AcceptedCommand | AcceptedCommands>;
    if (action === 'deactivate-all') request = this.api.deactivateAll(location!.id);
    else if (action === 'unlock') request = this.api.unlock(locker!.id);
    else if (action === 'reset') request = this.api.reset(locker!.id);
    else if (action === 'deactivate') request = this.api.deactivate(locker!.id);
    else if (action === 'activate') request = this.api.activate(locker!.id);
    else if (action === 'maintenance-on' || action === 'maintenance-off') request = this.api.setMaintenance(locker!.id, action === 'maintenance-on');
    else request = this.api.coolerOff(locker!.id);

    this.commandPending = true;
    this.pendingAction = null;
    const target = action === 'deactivate-all' ? location!.name : locker!.label;
    const label = `${this.actionLabelFor(action)} · ${target}`;
    this.actionMessage = `${label}: Sending command…`;
    this.liveSubscription.add(request.pipe(
      switchMap((accepted) => {
        this.actionMessage = `${label}: Waiting for the result…`;
        this.changeDetector.markForCheck();
        const ids = 'commandIds' in accepted ? accepted.commandIds : [accepted.commandId];
        return ids.length
          ? forkJoin(ids.map((id) => waitForCommand(id, this.api.partnerEvents$, () => this.api.getCommand(id))))
          : of([]);
      }),
    ).subscribe({
      next: (outcomes) => {
        this.finishCommand(`${label}: ${this.resultMessage(outcomes)}`);
        this.load();
      },
      error: (error: { status?: number; error?: { code?: string } }) => {
        const message = error.error?.code === 'device_offline'
          ? 'The locker is offline.'
          : error.status === 403 ? 'This account does not have permission to control this locker.'
            : 'Could not confirm that the backend accepted the command.';
        this.finishCommand(`${label}: ${message}`);
      },
    }));
  }

  private resultMessage(outcomes: (CommandOutcome | null)[]): string {
    if (!outcomes.length) return 'No lockers received a command.';
    if (outcomes.length === 1) {
      const [outcome] = outcomes;
      if (!outcome) return 'The command result could not be confirmed.';
      return outcome.state === 'SUCCESS' ? 'Command completed.' : commandFailureMessage(outcome.error);
    }
    const succeeded = outcomes.filter((outcome) => outcome?.state === 'SUCCESS').length;
    const failed = outcomes.filter((outcome) => outcome?.state === 'FAILED').length;
    return `${succeeded} completed, ${failed} failed, ${outcomes.length - succeeded - failed} unconfirmed.`;
  }

  private finishCommand(message: string): void {
    this.actionMessage = message;
    this.commandPending = false;
    this.changeDetector.markForCheck();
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

  humidityLabel(reading: ReadingEvent | null, emptyLabel = 'No reading'): string {
    return reading?.humidityPct == null ? emptyLabel : `${reading.humidityPct}%`;
  }

  private actionLabelFor(action: LockerAction): string {
    return action === 'deactivate-all' ? 'Bulk deactivation' : this.actionLabelText(action);
  }

  private actionLabelText(action: LockerAction): string {
    const labels: Record<LockerAction, string> = {
      unlock: 'Unlock', reset: 'Reset', deactivate: 'Deactivate', activate: 'Activate',
      'maintenance-on': 'Set maintenance', 'maintenance-off': 'Clear maintenance',
      'cooler-off': 'Cooler off', 'deactivate-all': 'Bulk deactivation',
    };
    return labels[action];
  }
}
