import { AfterViewInit, ChangeDetectorRef, Component, ElementRef, EventEmitter, Input, OnChanges, OnDestroy, Output, QueryList, SimpleChanges, ViewChild, ViewChildren, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { bufferTime, catchError, filter, from, map, mergeMap, of, Subject, Subscription, timeout, toArray } from 'rxjs';
import { BookingMode } from 'shared';
import { ApiService } from '../../core/services/api.service';

type Availability = 'checking' | 'available' | 'unavailable' | 'error';
interface Slot { iso: string; local: string; time: number; label: string; selectable: boolean; }
interface CalendarDay { date: Date; key: string; label: string; number: number; slots: Slot[]; }

@Component({
  selector: 'app-schedule-calendar',
  imports: [FormsModule],
  templateUrl: './schedule-calendar.html',
  styleUrl: './schedule-calendar.scss',
})
export class ScheduleCalendar implements OnChanges, AfterViewInit, OnDestroy {
  @Input({ required: true }) locationId = '';
  @Input({ required: true }) mode: BookingMode = 'COOLING';
  @Input({ required: true }) durationMin = 120;
  @Input() value = '';
  @Output() readonly valueChange = new EventEmitter<string>();
  @ViewChild('calendarScroll') private scroll?: ElementRef<HTMLElement>;
  @ViewChildren('slotElement') private elements?: QueryList<ElementRef<HTMLElement>>;

  readonly rows = Array.from({ length: 48 }, (_, index) => ({ index, label: index % 2 ? '' : `${String(index / 2).padStart(2, '0')}:00` }));
  readonly states = signal<Record<string, Availability>>({});
  readonly fallback = signal(false);
  readonly loading = signal(false);
  readonly offline = signal(false);
  readonly error = signal('');
  readonly selectionMessage = signal('');
  view: 'week' | 'day' = 'week';
  anchor = this.dayStart(new Date());
  days: CalendarDay[] = [];
  private request?: Subscription;
  private fallbackRequest?: Subscription;
  private observer?: IntersectionObserver;
  private readonly observed = new Set<string>();
  private readonly cache = new Map<string, Availability>();
  private queue?: Subject<Slot>;
  private generation = 0;
  private viewReady = false;
  private renderTimer?: ReturnType<typeof setTimeout>;

  constructor(private readonly api: ApiService, private readonly changeDetector: ChangeDetectorRef) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['locationId'] || changes['mode'] || changes['durationMin']) this.rebuild();
  }

  ngAfterViewInit(): void {
    this.viewReady = true;
    this.elements?.changes.subscribe(() => this.observeVisible());
    this.scrollToRelevantTime();
    this.observeVisible();
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.fallbackRequest?.unsubscribe();
    this.observer?.disconnect();
    if (this.renderTimer) clearTimeout(this.renderTimer);
  }

  get selectedLabel(): string {
    const time = new Date(this.value);
    return Number.isFinite(time.getTime()) ? new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(time) : '';
  }
  get dateValue(): string { return this.dateKey(this.anchor); }
  get minDate(): string { return this.dateKey(new Date()); }
  get maxDate(): string { const date = new Date(); date.setDate(date.getDate() + 30); return this.dateKey(date); }
  get title(): string {
    const formatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    return this.view === 'day' ? formatter.format(this.anchor) : `${formatter.format(this.days[0]?.date ?? this.anchor)} – ${formatter.format(this.days[this.days.length - 1]?.date ?? this.anchor)}`;
  }

  setView(view: 'week' | 'day'): void {
    if (this.view === view) return;
    this.view = view;
    this.rebuild();
  }

  changeDate(value: string): void {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    if (this.dateKey(date) !== value || value < this.minDate || value > this.maxDate) return;
    this.anchor = date;
    this.rebuild();
  }

  move(days: number): void {
    const date = new Date(this.anchor);
    date.setDate(date.getDate() + days);
    const key = this.dateKey(date);
    if (key < this.minDate) return this.changeDate(this.minDate);
    if (key > this.maxDate) return this.changeDate(this.maxDate);
    this.anchor = date;
    this.rebuild();
  }

  canMove(days: number): boolean {
    return days < 0 ? this.dateValue > this.minDate : this.dateValue < this.maxDate;
  }

  select(slot: Slot): void {
    if (!slot.selectable || slot.time <= Date.now() || this.offline() || this.states()[slot.iso] === 'unavailable') return;
    this.selectionMessage.set('');
    this.value = slot.local;
    this.valueChange.emit(slot.local);
  }

  isSelected(slot: Slot): boolean {
    const selected = new Date(this.value).getTime();
    return Number.isFinite(selected) && slot.time >= selected && slot.time < selected + this.durationMin * 60_000;
  }

  isSelectionStart(slot: Slot): boolean { return slot.local === this.value; }
  slotState(slot: Slot): Availability { return this.states()[slot.iso] ?? 'checking'; }
  slotLabel(day: CalendarDay, slot: Slot): string {
    if (!slot.selectable) return `${day.label} ${day.number}, ${slot.label}, outside the booking window`;
    const status = this.slotState(slot);
    const description = status === 'available' ? 'available' : status === 'unavailable' ? 'unavailable' : status === 'error' ? 'availability unknown' : 'checking availability';
    return `${day.label} ${day.number}, ${slot.label}, ${description}`;
  }

  retry(): void { this.cache.clear(); this.rebuild(); }

  private rebuild(): void {
    this.request?.unsubscribe();
    this.fallbackRequest?.unsubscribe();
    this.observer?.disconnect();
    if (this.renderTimer) clearTimeout(this.renderTimer);
    this.renderTimer = undefined;
    this.observed.clear();
    this.queue = undefined;
    const generation = ++this.generation;
    this.error.set('');
    this.offline.set(false);
    this.fallback.set(false);
    const first = new Date(this.anchor);
    const count = this.view === 'week' ? 5 : 1;
    this.days = Array.from({ length: count }, (_, index) => {
      const date = new Date(first); date.setDate(first.getDate() + index);
      const key = this.dateKey(date);
      const label = new Intl.DateTimeFormat('en-GB', { weekday: 'short' }).format(date);
      return { date, key, label, number: date.getDate(), slots: this.rows.map((row) => this.makeSlot(date, row.index)) };
    });
    const eligible = this.days.flatMap((day) => day.slots).filter((slot) => slot.selectable).sort((a, b) => a.time - b.time);
    if (!this.locationId || !eligible.length) { this.loading.set(false); this.states.set({}); return; }
    const cached: Record<string, Availability> = {};
    for (const slot of eligible) {
      const state = this.cache.get(this.cacheKey(slot));
      if (state) cached[slot.iso] = state;
    }
    this.states.set(cached);
    this.loading.set(true);
    const fromTime = eligible[0].iso;
    const toTime = new Date(eligible[eligible.length - 1].time + 30 * 60_000).toISOString();
    this.request = this.api.getCalendarAvailability(this.locationId, this.mode, fromTime, toTime, this.durationMin).subscribe({
      next: (response) => {
        if (generation !== this.generation) return;
        this.loading.set(false);
        this.offline.set(!response.online);
        if (response.online) {
          const result: Record<string, Availability> = {};
          for (const entry of response.slots) {
            const key = new Date(entry.start).toISOString();
            result[key] = entry.freeBoxes > 0 ? 'available' : 'unavailable';
            const slot = eligible.find((item) => item.iso === key);
            if (slot) this.cache.set(this.cacheKey(slot), result[key]);
          }
          this.states.set(result);
          this.clearUnavailableSelection(result);
        } else if (this.value) {
          this.value = '';
          this.valueChange.emit('');
          this.selectionMessage.set('This location is offline. Choose a time when it is available.');
        }
        this.changeDetector.markForCheck();
      },
      error: (error: unknown) => {
        if (generation !== this.generation) return;
        this.loading.set(false);
        if (error instanceof HttpErrorResponse && (error.status === 404 || error.status === 405)) this.startFallback(generation);
        else this.error.set('Availability could not be loaded. You can retry or select a time to check when booking.');
        this.changeDetector.markForCheck();
      },
    });
    this.observeVisible();
  }

  private startFallback(generation: number): void {
    this.fallback.set(true);
    const queue = new Subject<Slot>();
    this.queue = queue;
    this.fallbackRequest = queue.pipe(
      bufferTime(100),
      filter((slots) => slots.length > 0),
      mergeMap((slots) => from(slots).pipe(
        mergeMap((slot) => this.api.getLocationAvailability(this.locationId, this.mode, slot.iso, this.durationMin).pipe(
          timeout(15_000),
          catchError(() => of(null)),
          map((result) => ({ slot, result })),
        ), 3),
        toArray(),
      ), 1),
    ).subscribe((results) => {
      if (generation !== this.generation) return;
      const updates: Record<string, Availability> = {};
      for (const { slot, result } of results) {
        const state: Availability = result === null ? 'error' : result.available ? 'available' : 'unavailable';
        this.cache.set(this.cacheKey(slot), state);
        updates[slot.iso] = state;
      }
      this.states.update((current) => ({ ...current, ...updates }));
      this.clearUnavailableSelection(this.states());
      this.changeDetector.markForCheck();
    });
    this.observeVisible();
  }

  private clearUnavailableSelection(states: Record<string, Availability>): void {
    const selected = new Date(this.value);
    if (Number.isFinite(selected.getTime()) && states[selected.toISOString()] === 'unavailable') {
      this.value = '';
      this.valueChange.emit('');
      this.selectionMessage.set('That time is no longer available for this duration. Choose another start time.');
    }
  }

  private observeVisible(): void {
    if (!this.viewReady || !this.queue) return;
    if (this.renderTimer) clearTimeout(this.renderTimer);
    this.renderTimer = setTimeout(() => {
      this.observer?.disconnect();
      const elements = this.elements?.toArray() ?? [];
      if (typeof IntersectionObserver === 'undefined') {
        // Without viewport observation, check the selected day rather than issuing a all days' requests.
        for (const element of elements.filter((item) => item.nativeElement.dataset['date'] === this.dateValue)) this.enqueue(element.nativeElement);
        return;
      }
      const generation = this.generation;
      this.observer = new IntersectionObserver((entries) => {
        if (generation !== this.generation) return;
        for (const entry of entries) if (entry.isIntersecting) this.enqueue(entry.target as HTMLElement);
      }, { root: this.scroll?.nativeElement ?? null, rootMargin: '60px 0px' });
      for (const element of elements) this.observer.observe(element.nativeElement);
    }, 0);
  }

  private enqueue(element: HTMLElement): void {
    const iso = element.dataset['slot'];
    if (!this.queue || !iso || this.observed.has(iso) || this.states()[iso]) return;
    const slot = this.days.flatMap((day) => day.slots).find((item) => item.iso === iso);
    if (!slot?.selectable) return;
    this.observed.add(iso);
    this.queue?.next(slot);
  }

  private makeSlot(date: Date, index: number): Slot {
    const when = new Date(date.getFullYear(), date.getMonth(), date.getDate(), Math.floor(index / 2), index % 2 ? 30 : 0);
    const time = when.getTime();
    const label = `${String(when.getHours()).padStart(2, '0')}:${String(when.getMinutes()).padStart(2, '0')}`;
    return { time, label, iso: when.toISOString(), local: `${this.dateKey(when)}T${label}`, selectable: time > Date.now() && time <= Date.now() + 30 * 24 * 60 * 60_000 };
  }

  private cacheKey(slot: Slot): string { return `${this.locationId}|${this.mode}|${this.durationMin}|${slot.iso}`; }
  private dateKey(date: Date): string { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; }
  private dayStart(date: Date): Date { return new Date(date.getFullYear(), date.getMonth(), date.getDate()); }
  private scrollToRelevantTime(): void {
    if (this.scroll) this.scroll.nativeElement.scrollTop = Math.max(0, (new Date().getHours() - 1) * 2 * 28);
  }
}
