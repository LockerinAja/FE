import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin, Observable, of, Subscription, switchMap, timer, shareReplay } from 'rxjs';
import { BookingDto, BookingStatusEvent, BoxStatusEvent, commandFailureMessage, CommandOutcome, waitForCommand } from 'shared';
import { AcceptedCommand, AcceptedCommands, BoxSample, PartnerApiService, PartnerBox, PartnerLocation, PartnerOverview, ReadingEvent, LatencyPoint } from '../../core/services/partner-api.service';
import { applyPartnerEventToOverview } from '../../core/services/partner-overview-stream';

type LockerAction = 'unlock' | 'deactivate' | 'activate' | 'deactivate-all' | 'reset' | 'maintenance-on' | 'maintenance-off' | 'cooler-on' | 'cooler-off';
type LockerStatusFilter = 'ALL' | PartnerBox['status'];
type SensorKey = 'temperatureC' | 'humidityPct';
type ChartRange = '30m' | '6h' | '24h' | '3d';
interface ChartRangeOption { value: ChartRange; label: string; duration: number; tick: number; tickLabel: string; }

interface SensorPoint { x: number; y: number; value: string; time: string; }
interface SensorChart { start: number; end: number; title: string; unit: string; path: string; areas: string[]; points: SensorPoint[]; yTicks: { position: number; label: string }[]; isolated: SensorPoint[]; gaps: { start: number; end: number; path: string; area: string }[]; }
interface ChartState { key: SensorKey; title: string; unit: string; range: ChartRange; data: SensorChart | null; ticks: { position: number; label: string }[]; loading: boolean; error: boolean; activeIndex: number | null; activeGap: { x: number; time: string } | null; startLabel: string; endLabel: string; }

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
  latencyOpen = false;
  latencyLoading = false;
  latencyError = false;
  latencySeries: LatencyPoint[] = [];
  latencyChart: ChartState = { key: 'temperatureC', title: 'Latency', unit: ' ms', range: '6h', data: null, ticks: [], loading: false, error: false, activeIndex: null, activeGap: null, startLabel: '', endLabel: '' };
  charts: ChartState[] = [
    { key: 'temperatureC', title: 'Temperature', unit: '°C', range: '30m', data: null, ticks: [], loading: false, error: false, activeIndex: null, activeGap: null, startLabel: '', endLabel: '' },
    { key: 'humidityPct', title: 'Humidity', unit: '%', range: '30m', data: null, ticks: [], loading: false, error: false, activeIndex: null, activeGap: null, startLabel: '', endLabel: '' },
  ];
  readonly chartRanges: ChartRangeOption[] = [
    { value: '30m', label: '30 minutes', duration: 30 * 60_000, tick: 30_000, tickLabel: '30 seconds' },
    { value: '6h', label: '6 hours', duration: 6 * 3_600_000, tick: 5 * 60_000, tickLabel: '5 minutes' },
    { value: '24h', label: '24 hours', duration: 24 * 3_600_000, tick: 30 * 60_000, tickLabel: '30 minutes' },
    { value: '3d', label: '3 days', duration: 3 * 24 * 3_600_000, tick: 3_600_000, tickLabel: '1 hour' },
  ];
  selectedRange: ChartRange = '30m';
  rangeFor(chart: ChartState): ChartRangeOption { return this.chartRanges.find((range) => range.value === chart.range)!; }

  changeChartRange(range: ChartRange): void {
    if (this.selectedRange === range || !this.chartRanges.some((option) => option.value === range)) return;
    this.selectedRange = range;
    for (const chart of this.charts) {
      chart.range = range;
      chart.data = null;
      chart.activeIndex = null;
      chart.activeGap = null;
      chart.ticks = [];
    }
    this.loadSamples();
  }
  private readonly liveSubscription = new Subscription();
  private overviewRequest?: Subscription;
  private bookingRequest?: Subscription;
  private latencyRequest?: Subscription;
  private readonly samplesRequests = new Map<SensorKey, Subscription>();

  constructor(private readonly api: PartnerApiService, private readonly changeDetector: ChangeDetectorRef) {}
  ngOnInit(): void {
    this.load();
    this.liveSubscription.add(timer(30_000, 30_000).subscribe(() => this.loadSamples()));
    this.liveSubscription.add(timer(60_000, 60_000).subscribe(() => this.changeDetector.markForCheck()));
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
    this.latencyRequest?.unsubscribe();
    this.samplesRequests.forEach((request) => request.unsubscribe());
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
      const textMatches = !query || `${locker.id} ${locker.label} ${this.lockerLabel(locker.label)} ${locker.currentBookingId ?? ''}`.toLowerCase().includes(query);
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
        if (!data.locations.some((location) => location.id === this.selectedLocationId)) {
          this.latencyRequest?.unsubscribe();
          this.latencyOpen = this.latencyLoading = this.latencyError = false;
          this.latencySeries = [];
          this.selectedLocationId = data.locations[0]?.id ?? '';
        }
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
    this.latencyRequest?.unsubscribe();
    this.latencyOpen = this.latencyLoading = this.latencyError = false;
    this.latencySeries = [];
    this.selectedLocationId = locationId;
    this.selectedStatus = 'ALL';
    this.searchTerm = '';
    this.setSelectedLocker(this.lockers[0] ?? null);
  }

  toggleLatency(): void {
    this.latencyOpen = !this.latencyOpen;
    if (this.latencyOpen) this.loadLatency();
    else this.latencyRequest?.unsubscribe();
  }

  loadLatency(): void {
    if (!this.selectedLocationId) return;
    this.latencyRequest?.unsubscribe();
    this.latencyLoading = true;
    this.latencyError = false;
    this.latencyRequest = this.api.latency(this.selectedLocationId).subscribe({
      next: (locations) => {
        this.latencySeries = [...(locations.find((item) => item.locationId === this.selectedLocationId)?.series ?? [])]
          .filter((sample) => Number.isFinite(Date.parse(sample.ts)) && Number.isFinite(sample.rttMs))
          .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
        const chart = this.latencyChart;
        const samples = this.latencySeries.map((sample) => ({ ts: sample.ts, temperatureC: sample.rttMs, humidityPct: null }));
        const first = samples.length ? Date.parse(samples[0].ts) : Date.now() - 3_600_000;
        const last = samples.length ? Date.parse(samples[samples.length - 1].ts) : first;
        chart.data = this.makeChart(samples, 'temperatureC', 'Latency', ' ms', first, last > first ? last : first + 30_000, '6h');
        chart.startLabel = this.formatLatencyTime(new Date(first).toISOString());
        chart.endLabel = last > first ? this.formatLatencyTime(new Date(last).toISOString()) : '';
        chart.activeIndex = null;
        chart.activeGap = null;
        this.latencyLoading = false;
        this.changeDetector.markForCheck();
      },
      error: () => { this.latencyLoading = false; this.latencyError = true; this.changeDetector.markForCheck(); },
    });
  }

  formatLatencyTime(value: string): string {
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(value));
  }

  get hasRunningCoolingBooking(): boolean {
    const booking = this.currentBooking;
    return !!this.selectedLocker?.hasCooler && !this.bookingLoading && !this.bookingError
      && !!booking && booking.mode === 'COOLING' && !['CANCELLED', 'COMPLETED'].includes(booking.status)
      && Date.now() >= Date.parse(booking.startTime) && Date.now() < Date.parse(booking.endTime);
  }

  get canControlCooling(): boolean {
    return this.hasRunningCoolingBooking && this.selectedLocker?.status !== 'OFFLINE';
  }

  selectLocker(locker: PartnerBox): void {
    this.setSelectedLocker(locker);
  }

  private setSelectedLocker(locker: PartnerBox | null): void {
    const changed = this.selectedLocker?.id !== locker?.id;
    if (changed) {
      this.currentBooking = null;
      this.samplesRequests.forEach((request) => request.unsubscribe());
      for (const chart of this.charts) {
        chart.data = null;
        chart.activeIndex = null;
        chart.activeGap = null;
        chart.ticks = [];
        chart.loading = chart.error = false;
      }
    }
    this.selectedLocker = locker;
    this.loadBoxBooking();
    if (changed && locker) this.loadSamples();
  }

  loadSamples(onlyChart?: ChartState): void {
    const locker = this.selectedLocker;
    if (!locker) return;
    const charts = onlyChart ? [onlyChart] : this.charts;
    const end = Date.now();
    const requests = new Map<ChartRange, Observable<BoxSample[]>>();
    for (const chart of charts) {
      this.samplesRequests.get(chart.key)?.unsubscribe();
      const range = this.rangeFor(chart);
      const start = end - range.duration;
      chart.loading = !chart.data;
      let request = requests.get(range.value);
      if (!request) {
        request = this.api.boxSamples(locker.id, new Date(start).toISOString(), new Date(end).toISOString()).pipe(
          shareReplay({ bufferSize: 1, refCount: true }),
        );
        requests.set(range.value, request);
      }
      this.samplesRequests.set(chart.key, request.subscribe({
        next: (samples) => {
          const times = samples.flatMap((sample) => {
            const time = Date.parse(sample.ts);
            return sample[chart.key] != null && Number.isFinite(sample[chart.key]) && Number.isFinite(time) && time >= start && time <= end
              ? [time] : [];
          });
          const firstReading = times.reduce((first, time) => Math.min(first, time), Infinity);
          const lastReading = times.reduce((last, time) => Math.max(last, time), -Infinity);
          const plotStart = Number.isFinite(firstReading) ? firstReading : start;
          // A single reading needs a non-zero scale, but remains one actual sample.
          const plotEnd = lastReading > plotStart ? lastReading : plotStart + range.tick;
          const inRange = samples.filter((sample) => {
            const time = Date.parse(sample.ts);
            return time >= start && time <= end;
          });
          chart.data = this.makeChart(inRange, chart.key, chart.title, chart.unit, plotStart, plotEnd, range.value);
          chart.activeIndex = null;
          chart.activeGap = null;
          const hour = new Date(plotStart);
          hour.setMinutes(0, 0, 0);
          const firstTick = range.value === '3d'
            ? hour.getTime() + (hour.getTime() < plotStart ? range.tick : 0) : plotStart;
          const axisEnd = lastReading > plotStart ? lastReading : plotStart;
          const tickLength = Math.max(0, Math.floor((axisEnd - firstTick) / range.tick) + 1);
          const labelEvery = Math.max(1, Math.ceil(tickLength / 4));
          chart.startLabel = this.formatAxisTime(plotStart, range.value);
          chart.endLabel = lastReading > plotStart ? this.formatAxisTime(lastReading, range.value) : '';
          chart.ticks = Array.from({ length: tickLength }, (_, index) => {
            const tickTime = firstTick + index * range.tick;
            const position = (tickTime - plotStart) / (plotEnd - plotStart) * 100;
            return { position, label: position >= 18 && position <= 82 && index % labelEvery === 0
              ? this.formatAxisTime(tickTime, range.value) : '' };
          });
          chart.loading = chart.error = false;
          this.changeDetector.markForCheck();
        },
        error: () => {
          chart.loading = false;
          chart.error = true;
          this.changeDetector.markForCheck();
        },
      }));
    }
  }

  private makeChart(samples: BoxSample[], key: SensorKey, title: string, unit: string, start: number, end: number, range: ChartRange): SensorChart {
    const valid = samples.filter((sample) => sample[key] != null && Number.isFinite(sample[key]) && Number.isFinite(Date.parse(sample.ts)))
      .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
    const values = valid.map((sample) => sample[key]!);
    const min = values.length ? Math.min(...values) : 0;
    const max = values.length ? Math.max(...values) : 0;
    const padding = Math.max((max - min) * .15, 1);
    const yTicks = Array.from({ length: 5 }, (_, index) => ({
      position: 12 + index * 19,
      label: `${(max + padding - (max - min + 2 * padding) * index / 4).toFixed(1)}${unit}`,
    }));
    let previous = 0;
    const points = valid.map((sample) => {
      const time = Date.parse(sample.ts);
      const x = Math.max(0, Math.min(100, (time - start) / (end - start) * 100));
      const y = 88 - (sample[key]! - min + padding) / (max - min + 2 * padding) * 76;
      const point = { x, y, value: `${sample[key]!.toFixed(1)}${unit}`, time: this.formatAxisTime(time, range), breakBefore: previous > 0 && time - previous > 90_000 };
      previous = time;
      return point;
    });
    const segments: typeof points[] = [];
    for (const point of points) {
      if (!segments.length || point.breakBefore) segments.push([]);
      segments[segments.length - 1].push(point);
    }
    const areas = segments.filter((segment) => segment.length > 1).map((segment) =>
      `M ${segment[0].x} 100 ${segment.map((point) => `L ${point.x} ${point.y}`).join(' ')} L ${segment[segment.length - 1].x} 100 Z`);
    const gaps = points.flatMap((point, index) => point.breakBefore && index > 0
      ? [{ start: points[index - 1].x, end: point.x,
        path: `M ${points[index - 1].x} ${points[index - 1].y} L ${point.x} ${point.y}`,
        area: `M ${points[index - 1].x} ${points[index - 1].y} L ${point.x} ${point.y} L ${point.x} 100 L ${points[index - 1].x} 100 Z`,
      }] : []);
    const isolated = segments.filter((segment) => segment.length === 1).map((segment) => segment[0]);
    return { start, end, title, unit, points, yTicks, isolated, areas, gaps,
      path: points.map((point, i) => `${i === 0 || point.breakBefore ? 'M' : 'L'} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(' ') };
  }

  inspectChart(event: PointerEvent, chart: ChartState): void {
    const points = chart.data?.points;
    if (!points?.length) return;
    const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (!bounds.width) return;
    const x = Math.max(0, Math.min(100, (event.clientX - bounds.left) / bounds.width * 100));
    if (chart.data!.gaps.some((gap) => x > gap.start && x < gap.end)) {
      chart.activeIndex = null;
      chart.activeGap = { x, time: this.formatAxisTime(chart.data!.start + (chart.data!.end - chart.data!.start) * x / 100, chart.range) };
      return;
    }
    chart.activeGap = null;
    let low = 0;
    let high = points.length - 1;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (points[middle].x < x) low = middle + 1;
      else high = middle;
    }
    chart.activeIndex = low > 0 && x - points[low - 1].x <= points[low].x - x ? low - 1 : low;
  }

  clearChartInspection(chart: ChartState): void {
    chart.activeIndex = null;
    chart.activeGap = null;
  }

  navigateChart(event: KeyboardEvent, chart: ChartState): void {
    const points = chart.data?.points;
    if (!points?.length) return;
    if (event.key === 'Escape') { this.clearChartInspection(chart); return; }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    chart.activeGap = null;
    const step = event.key === 'ArrowRight' ? 1 : -1;
    chart.activeIndex = chart.activeIndex === null
      ? (step > 0 ? 0 : points.length - 1)
      : Math.max(0, Math.min(points.length - 1, chart.activeIndex + step));
  }

  private formatAxisTime(time: number, range: ChartRange): string {
    const options: Intl.DateTimeFormatOptions = range === '3d'
      ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }
      : range === '30m'
        ? { hour: '2-digit', minute: '2-digit', second: '2-digit' }
        : { hour: '2-digit', minute: '2-digit' };
    return new Intl.DateTimeFormat('en-GB', options).format(new Date(time));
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
      case 'deactivate': return 'Deactivate locker';
      case 'activate': return 'Activate locker';
      case 'deactivate-all': return 'Deactivate all lockers';
      case 'reset': return 'Force complete booking for';
      case 'maintenance-on': return 'Start maintenance for';
      case 'maintenance-off': return 'End maintenance for';
      case 'cooler-on': return 'Turn cooling on for';
      case 'cooler-off': return 'Turn cooling off for';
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
    else if (action === 'deactivate') request = this.api.deactivate(locker!.id);
    else if (action === 'activate') request = this.api.activate(locker!.id);
    else if (action === 'reset') request = this.api.reset(locker!.id);
    else if (action === 'maintenance-on' || action === 'maintenance-off') request = this.api.setMaintenance(locker!.id, action === 'maintenance-on');
    else if (action === 'cooler-on') request = this.api.coolerOn(locker!.id);
    else request = this.api.coolerOff(locker!.id);

    this.commandPending = true;
    this.pendingAction = null;
    const target = action === 'deactivate-all' ? location!.name : this.lockerLabel(locker!.label);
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
        const outcome = this.resultMessage(outcomes);
        const cooling = action === 'cooler-on' || action === 'cooler-off';
        this.finishCommand(`${label}: ${cooling && outcomes.length === 1 && outcomes[0]?.state === 'SUCCESS' ? 'Cooling setting updated. Check the device reading for its current state.' : outcome}`);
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

  lockerLabel(label: string): string {
    return label.replace(/^\s*box\b/i, 'Locker');
  }

  remainingTime(endTime: string | null | undefined): string {
    if (!endTime || !Number.isFinite(Date.parse(endTime))) return '—';
    const minutes = Math.max(0, Math.ceil((Date.parse(endTime) - Date.now()) / 60_000));
    if (!minutes) return 'Ended';
    const hours = Math.floor(minutes / 60);
    return hours ? `${hours}h ${minutes % 60}m` : `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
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
      unlock: 'Unlock', deactivate: 'Deactivate', activate: 'Activate', 'deactivate-all': 'Bulk deactivation',
      reset: 'Force complete', 'maintenance-on': 'Start maintenance', 'maintenance-off': 'End maintenance',
      'cooler-on': 'Cooling on', 'cooler-off': 'Cooling off',
    };
    return labels[action];
  }
}
