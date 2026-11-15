import { ChangeDetectorRef, Component, DestroyRef, inject, OnDestroy, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom, from, map, Observable, of, Subscription, switchMap, timeout, timer } from 'rxjs';
import { getLocationPhoto } from '../../core/location-photo';
import { BookingSummary, BookingSummaryData } from '../../components/booking-summary/booking-summary';
import { Button } from '../../components/button/button';
import { CourierPinCard } from '../../components/courier-pin-card/courier-pin-card';
import { ApiService, CommandResponse } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { CustomerLiveService } from '../../core/services/customer-live.service';
import { BookingDto, BookingStatusEvent, BoxStatusEvent, commandFailureMessage, ReadingEvent, StreamStatus, waitForCommand } from 'shared';

@Component({
  selector: 'app-booking',
  imports: [RouterLink, BookingSummary, Button, CourierPinCard],
  templateUrl: './booking.html',
  styleUrl: './booking.scss',
})
export class Booking implements OnInit, OnDestroy {
  helpOpen = false;
  actionMessage = '';
  loadError = '';
  noBooking = false;
  booking: BookingSummaryData | null = null;
  customerPin: string | null = null;
  courierPin: string | null = null;
  bookingData: BookingDto | null = null;
  isLoading = true;
  isGeneratingDeliveryPin = false;
  actionPending = false;
  confirmCancellation = false;
  boxReading: ReadingEvent | null = null;
  boxStatus: BoxStatusEvent['status'] | null = null;
  boxStreamStatus: StreamStatus = 'disconnected';
  userStreamStatus: StreamStatus = 'connecting';

  private readonly destroyRef = inject(DestroyRef);
  private readonly live = inject(CustomerLiveService);
  private now = Date.now();
  private boxStream?: Subscription;
  private streamBoxId?: string;
  private bookingRequest?: Subscription;
  private actionRequest?: Subscription;

  constructor(
    private apiService: ApiService,
    private authService: AuthService,
    private changeDetector: ChangeDetectorRef,
    private route: ActivatedRoute,
  ) {}

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.actionRequest?.unsubscribe();
      this.actionMessage = '';
      this.actionPending = false;
      this.confirmCancellation = false;
      this.helpOpen = false;
      this.bookingData = this.booking = null;
      this.syncBoxStream();
      this.loadBooking();
    });

    this.live.events$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event.type !== 'booking_status' || this.isLoading) return;
      const change = event.data as BookingStatusEvent;
      const booking = this.bookingData;
      if (booking?.id === change.bookingId) {
        this.setBooking({ ...booking, status: change.status });
        this.loadBooking(false);
      } else if (!this.route.snapshot.paramMap.has('id') && this.noBooking) {
        this.loadBooking();
      }
    });
    this.live.status$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((status) => {
      this.userStreamStatus = status;
      if (status === 'connected' && !this.isLoading) this.loadBooking(false);
      this.changeDetector.markForCheck();
    });
    timer(1_000, 1_000).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.now = Date.now();
      this.syncBoxStream();
      this.changeDetector.markForCheck();
    });
  }

  ngOnDestroy(): void {
    this.bookingRequest?.unsubscribe();
    this.actionRequest?.unsubscribe();
    this.boxStream?.unsubscribe();
  }

  get isCurrentBooking(): boolean {
    const status = this.bookingData?.status;
    return !!status && status !== 'CANCELLED' && status !== 'COMPLETED';
  }

  get canUnlock(): boolean {
    return this.isCurrentBooking && this.now >= Date.parse(this.bookingData!.startTime);
  }

  get canCancel(): boolean {
    return this.bookingData?.status === 'BOOKED' && this.now < Date.parse(this.bookingData.startTime);
  }

  get canTurnOffCooler(): boolean {
    return this.canUnlock && this.bookingData?.mode === 'COOLING'
      && !this.bookingData.coolerSuppressed && this.now < Date.parse(this.bookingData.endTime);
  }

  private loadBooking(showLoading = true): void {
    this.bookingRequest?.unsubscribe();
    if (showLoading) {
      this.isLoading = true;
      this.noBooking = false;
      this.loadError = '';
      this.changeDetector.markForCheck();
    }
    const bookingId = this.route.snapshot.paramMap.get('id') ?? this.bookingData?.id;
    this.bookingRequest = from(this.authService.ensureSession()).pipe(
      switchMap(() => bookingId ? this.apiService.getBooking(bookingId) : this.findCurrentBooking()),
    ).subscribe({
      next: (booking) => {
        if (booking) this.setBooking(booking);
        this.noBooking = !booking;
        this.loadError = '';
        this.isLoading = false;
        this.changeDetector.markForCheck();
      },
      error: (error: unknown) => {
        if (showLoading) {
          this.loadError = error instanceof HttpErrorResponse && error.status === 0
            ? 'The booking service could not be reached. Check your connection and try again.'
            : 'Unable to load booking details right now. Please try again.';
        }
        this.isLoading = false;
        this.changeDetector.markForCheck();
      },
    });
  }

  private findCurrentBooking(): Observable<BookingDto | null> {
    return this.apiService.getMyBookings('active').pipe(
      switchMap(([active]) => active ? of(active) : this.apiService.getMyBookings('upcoming').pipe(
        map(([upcoming]) => upcoming ?? null),
      )),
    );
  }

  private syncBoxStream(): void {
    const boxId = this.canUnlock ? this.bookingData?.boxId : undefined;
    if (boxId === this.streamBoxId) return;
    this.boxStream?.unsubscribe();
    this.streamBoxId = boxId;
    this.boxReading = this.boxStatus = null;
    if (!boxId) return;
    this.boxStream = this.live.boxStream(boxId, (status) => {
      this.boxStreamStatus = status;
      this.changeDetector.markForCheck();
    }).subscribe({
      next: (event) => {
        if (event.type === 'reading') this.boxReading = event.data as ReadingEvent;
        if (event.type === 'box_status') this.boxStatus = (event.data as BoxStatusEvent).status;
        this.changeDetector.markForCheck();
      },
      error: () => this.loadBooking(false),
    });
  }

  async generateDeliveryPin(): Promise<void> {
    if (!this.bookingData || !this.isCurrentBooking || this.isGeneratingDeliveryPin || this.actionPending) return;
    const { id } = this.bookingData;

    this.isGeneratingDeliveryPin = true;
    this.actionMessage = '';
    try {
      const response = await firstValueFrom(this.apiService.generateDeliveryPin(id));
      if (id !== this.bookingData?.id || !this.isCurrentBooking) return;
      this.courierPin = response.pin;
      this.saveSessionPin(`chillpod:courier-pin:${id}`, response.pin);
      this.actionMessage = 'Courier PIN generated successfully.';
    } catch (error) {
      console.error('Failed to generate delivery PIN:', error);
      this.actionMessage = 'Could not generate a Courier PIN. Please try again.';
    } finally {
      this.isGeneratingDeliveryPin = false;
      this.changeDetector.markForCheck();
    }
  }

  async copyPin(pin: string, label: string): Promise<void> {
    if (!pin) return;

    try {
      await navigator.clipboard.writeText(pin);
      this.actionMessage = `${label} PIN copied to clipboard.`;
      this.changeDetector.markForCheck();
    } catch {
      this.actionMessage = 'Unable to copy the PIN on this device.';
      this.changeDetector.markForCheck();
    }
  }

  async sharePin(pin: string, label: string): Promise<void> {
    if (!pin) return;

    if (navigator.share) {
      try {
        await navigator.share({ title: `ChillPod ${label} PIN`, text: `${label} PIN: ${pin}` });
        this.actionMessage = `${label} PIN shared.`;
        this.changeDetector.markForCheck();
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }

    await this.copyPin(pin, label);
  }

  openLocker(): void {
    if (!this.canUnlock || !this.bookingData || this.actionPending) return;
    this.sendCommand(this.apiService.unlockBox(this.bookingData.id), 'Unlock', 'The locker was unlocked.');
  }

  turnOffCooler(): void {
    if (!this.canTurnOffCooler || !this.bookingData || this.actionPending) return;
    this.sendCommand(this.apiService.turnOffCooler(this.bookingData.id), 'Cooler off', 'The cooler was turned off.');
  }

  cancelBooking(): void {
    if (!this.canCancel || !this.bookingData || this.actionPending || this.isGeneratingDeliveryPin || !this.confirmCancellation) return;
    this.confirmCancellation = false;
    this.actionPending = true;
    this.actionMessage = 'Cancelling booking…';
    this.actionRequest = this.apiService.cancelBooking(this.bookingData.id).pipe(timeout(20_000)).subscribe({
      next: (booking) => {
        this.bookingRequest?.unsubscribe();
        this.setBooking(booking);
        this.finishAction('Booking cancelled.');
      },
      error: (error: unknown) => {
        this.finishAction(this.actionError(error, 'Could not cancel the booking.'));
        this.loadBooking(false);
      },
    });
  }

  private sendCommand(request: Observable<CommandResponse>, label: string, successMessage: string): void {
    this.actionPending = true;
    this.actionMessage = `Sending ${label.toLowerCase()} command…`;
    this.actionRequest = request.pipe(
      timeout(20_000),
      switchMap(({ commandId }) => {
        this.actionMessage = 'Command accepted. Waiting for the result…';
        this.changeDetector.markForCheck();
        return waitForCommand(commandId, this.live.events$, () => this.apiService.getCommand(commandId));
      }),
    ).subscribe({
      next: (result) => {
        if (!result) {
          this.finishAction('The command result could not be confirmed.');
        } else if (result.state === 'SUCCESS') {
          if (label === 'Cooler off' && this.bookingData) {
            this.setBooking({ ...this.bookingData, coolerSuppressed: true });
            this.loadBooking(false);
          }
          this.finishAction(successMessage);
        } else {
          this.finishAction(commandFailureMessage(result.error));
        }
      },
      error: (error: unknown) => this.finishAction(this.actionError(error, `Could not send the ${label.toLowerCase()} command.`)),
    });
  }

  private actionError(error: unknown, fallback: string): string {
    if (!(error instanceof HttpErrorResponse)) return fallback;
    switch (error.error?.code) {
      case 'device_offline': return 'The locker is offline. Please try again later.';
      case 'booking_ended': return 'This booking has ended.';
      case 'booking_not_cancellable': return 'This booking can no longer be cancelled.';
      case 'forbidden':
      case 'validation_error': return error.error.detail || fallback;
      default: return fallback;
    }
  }

  private finishAction(message: string): void {
    this.actionMessage = message;
    this.actionPending = false;
    this.changeDetector.markForCheck();
  }

  private setBooking(booking: BookingDto): void {
    this.helpOpen = false;
    this.bookingData = booking;
    this.customerPin = this.readSessionPin(`chillpod:locker-pin:${booking.id}`);
    this.courierPin = this.readSessionPin(`chillpod:courier-pin:${booking.id}`);
    this.booking = {
      status: this.formatBookingStatus(booking.status),
      locationName: booking.locationName,
      locationAddress: '',
      coverImageUrl: getLocationPhoto(booking.locationName),
      details: [
        { label: 'Locker Number', value: booking.boxLabel, tone: 'blue' },
        { label: 'Duration', value: this.formatDuration(booking.durationMin) },
        { label: 'Booking Time', value: this.formatDateTime(booking.startTime) },
        { label: 'Pick Up Deadline', value: this.formatDateTime(booking.endTime), tone: 'orange' },
      ],
    };
    this.syncBoxStream();
    this.changeDetector.markForCheck();
  }

  formatBookingStatus(status: string): string {
    const labels: Record<string, string> = {
      BOOKED: 'Booked',
      IN_USE: 'In Use',
      DELIVERED: 'Delivered',
      PICKED_UP: 'Picked Up',
      OVERDUE: 'Overdue',
      COMPLETED: 'Completed',
      CANCELLED: 'Cancelled',
      AVAILABLE: 'Available',
      OFFLINE: 'Offline',
      DEACTIVATED: 'Deactivated',
      MAINTENANCE: 'In maintenance',
    };
    return labels[status] ?? status;
  }

  private formatDuration(minutes: number): string {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours && mins) return `${hours} Hours ${mins} Minutes`;
    if (hours) return `${hours} ${hours === 1 ? 'Hour' : 'Hours'}`;
    return `${mins} Minutes`;
  }

  private formatDateTime(isoString: string): string {
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(isoString));
  }

  private readSessionPin(key: string): string | null {
    try {
      return sessionStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private saveSessionPin(key: string, pin: string): void {
    try {
      sessionStorage.setItem(key, pin);
    } catch (error) {
      console.warn('Could not keep the PIN for this browser session:', error);
    }
  }
}
