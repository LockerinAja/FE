import { Location } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiStreamEvent, BookingDto, StreamStatus } from 'shared';

import { Booking } from './booking';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { CustomerLiveService } from '../../core/services/customer-live.service';

describe('Booking', () => {
  let fixture: ComponentFixture<Booking>;
  let backendBooking: BookingDto | null;
  let userEvents: Subject<ApiStreamEvent>;
  let boxEvents: Subject<ApiStreamEvent>;
  let cancelBooking: ReturnType<typeof vi.fn>;
  let generateDeliveryPin: ReturnType<typeof vi.fn>;
  let turnOffCooler: ReturnType<typeof vi.fn>;
  let turnOnCooler: ReturnType<typeof vi.fn>;
  let boxStream: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    backendBooking = null;
    userEvents = new Subject();
    boxEvents = new Subject();
    cancelBooking = vi.fn(() => {
      backendBooking = { ...backendBooking!, status: 'CANCELLED' };
      return of(backendBooking);
    });
    turnOffCooler = vi.fn(() => of({ commandId: 'cooler-a' }));
    turnOnCooler = vi.fn(() => of({ commandId: 'cooler-on-a' }));
    generateDeliveryPin = vi.fn(() => of({ pin: '9876543210' }));
    boxStream = vi.fn((_id: string, onStatus: (status: StreamStatus) => void) => {
      onStatus('connected');
      return boxEvents;
    });
    await TestBed.configureTestingModule({
      imports: [Booking],
      providers: [
        provideRouter([{ path: 'booking/:id', component: Booking }, { path: 'booking', component: Booking }]),
        { provide: ApiService, useValue: {
          getMyBookings: () => of(backendBooking ? [backendBooking] : []),
          getBooking: (id: string) => of(backendBooking?.id === id ? backendBooking : null),
          cancelBooking,
          generateDeliveryPin,
          turnOffCooler,
          turnOnCooler,
        } },
        { provide: AuthService, useValue: { ensureSession: () => Promise.resolve() } },
        { provide: CustomerLiveService, useValue: { events$: userEvents, status$: of('connected'), boxStream } },
      ],
    }).compileComponents();

  });

  it('should create', () => {
    expect(TestBed.createComponent(Booking).componentInstance).toBeTruthy();
  });

  it('shows freshly issued PINs with the allowed actions and discards them on revisit', async () => {
    const lockerPin = '0123456789';
    const courierPin = '9876543210';
    backendBooking = sampleBooking(-15, 15);
    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);
    const issued = { booking: backendBooking, pin: lockerPin };
    await router.navigate(['/booking', 'booking-a'], { info: issued });
    harness.detectChanges();
    const view = harness.routeNativeElement!;

    expect(view.textContent).toContain(lockerPin);
    expect(view.querySelector('[aria-label="Copy locker pin"]')).not.toBeNull();
    expect(view.querySelector('[aria-label="Share locker pin"]')).toBeNull();
    expect(issued.pin).toBe('');
    expect(TestBed.inject(Location).getState()).not.toHaveProperty('pin');

    const buttons = [...view.querySelectorAll('button')];
    buttons.find((element) => element.textContent?.trim() === 'Generate Courier PIN')!.click();
    harness.detectChanges();
    expect(generateDeliveryPin).toHaveBeenCalledExactlyOnceWith('booking-a');
    expect(view.textContent).toContain(courierPin);
    expect(view.querySelector('[aria-label="Copy courier pin"]')).not.toBeNull();
    expect(view.querySelector('[aria-label="Share courier pin"]')).not.toBeNull();
    expect(sessionStorage.getItem('chillpod:courier-pin:booking-a')).toBeNull();

    userEvents.next({ type: 'booking_status', data: { bookingId: 'booking-a', status: 'IN_USE' } });
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(view.textContent).toContain(lockerPin);
    expect(view.textContent).toContain(courierPin);

    await harness.navigateByUrl('/booking');
    const reopened = await harness.navigateByUrl('/booking/booking-a', Booking);
    expect(reopened.customerPin).toBeNull();
    expect(reopened.courierPin).toBeNull();
    expect(harness.routeNativeElement?.textContent).not.toContain(lockerPin);
    expect(harness.routeNativeElement?.textContent).not.toContain(courierPin);
  });

  it('offers booking guidance when there is no reservation and removes it once a booking exists', async () => {
    fixture = TestBed.createComponent(Booking);
    fixture.detectChanges();
    const overlay = () => fixture.nativeElement.querySelector('app-loading-overlay');
    expect(overlay()?.textContent).toContain('Loading booking details');
    expect(button('Need Help?')).toBeUndefined();
    await render();
    expect(overlay()).toBeNull();

    button('Need Help?')!.click();
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog.textContent).toContain('Book a locker from Home to get started.');
    expect(dialog.querySelector('a')).toBeNull();

    backendBooking = sampleBooking(30, 60);
    userEvents.next({ type: 'booking_status', data: { bookingId: 'booking-a', status: 'BOOKED' } });
    fixture.detectChanges();
    expect(overlay()).toBeNull();
    await render();
    expect(fixture.componentInstance.bookingData?.id).toBe('booking-a');
    expect(button('Need Help?')).toBeUndefined();
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
  });

  it('cancels an upcoming booking after confirmation and renders the returned status', async () => {
    backendBooking = sampleBooking(30, 60);
    fixture = TestBed.createComponent(Booking);
    await render();
    expect(button('Open Locker')).toBeUndefined();
    expect(boxStream).not.toHaveBeenCalled();

    button('Cancel booking')!.click();
    fixture.detectChanges();
    expect(cancelBooking).not.toHaveBeenCalled();
    button('Confirm cancellation')!.click();
    fixture.detectChanges();

    expect(cancelBooking).toHaveBeenCalledExactlyOnceWith('booking-a');
    expect(fixture.nativeElement.textContent).toContain('Booking cancelled.');
    expect(button('Cancel booking')).toBeUndefined();
  });

  it('updates active readings and reports the final cooler command outcome', async () => {
    backendBooking = sampleBooking(-15, 15);
    fixture = TestBed.createComponent(Booking);
    await render();
    expect(boxStream).toHaveBeenCalledWith('box-a', expect.any(Function));
    expect(button('Turn cooler off')).toBeUndefined();
    boxEvents.next({ type: 'reading', data: { temperatureC: 4, humidityPct: 51, coolerOn: false } });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('4 °C');
    expect(fixture.nativeElement.textContent).toContain('51%');
    expect(fixture.nativeElement.textContent).toContain('Cooler statusOff');
    expect(button('Turn cooler off')).toBeUndefined();

    boxEvents.next({ type: 'reading', data: { temperatureC: 4, humidityPct: 51, coolerOn: true } });
    fixture.detectChanges();

    button('Turn cooler off')!.click();
    fixture.detectChanges();
    expect(turnOffCooler).toHaveBeenCalledExactlyOnceWith('booking-a');
    expect(fixture.nativeElement.textContent).toContain('Waiting for the result');
    expect(button('Open Locker')!.disabled).toBe(true);

    backendBooking = { ...backendBooking, coolerSuppressed: true };
    userEvents.next({ type: 'command_result', data: { commandId: 'cooler-a', state: 'SUCCESS' } });
    await render();
    expect(fixture.nativeElement.textContent).toContain('Cooling setting disabled.');
    expect(button('Turn cooler off')).toBeUndefined();
    expect(button('Open Locker')!.disabled).toBe(false);
    button('Turn cooler on')!.click();
    fixture.detectChanges();
    expect(turnOnCooler).toHaveBeenCalledExactlyOnceWith('booking-a');
    backendBooking = { ...backendBooking, coolerSuppressed: false };
    userEvents.next({ type: 'command_result', data: { commandId: 'cooler-on-a', state: 'SUCCESS' } });
    await render();
    expect(fixture.nativeElement.textContent).toContain('Cooling setting enabled.');
    expect(button('Turn cooler on')).toBeUndefined();

    backendBooking = { ...backendBooking, status: 'COMPLETED' };
    userEvents.next({ type: 'booking_status', data: { bookingId: 'booking-a', status: 'COMPLETED' } });
    await render();
    expect(boxEvents.observed).toBe(false);
    expect(fixture.nativeElement.textContent).not.toContain('Locker readings');
  });

  it('shows the command error and keeps the cooler action available after failure', async () => {
    backendBooking = sampleBooking(-15, 15);
    fixture = TestBed.createComponent(Booking);
    await render();
    boxEvents.next({ type: 'reading', data: { coolerOn: true } });
    fixture.detectChanges();
    button('Turn cooler off')!.click();
    userEvents.next({ type: 'command_result', data: { commandId: 'cooler-a', state: 'FAILED', error: 'timeout' } });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('timeout');
    expect(button('Turn cooler off')).toBeDefined();
  });

  function button(label: string): HTMLButtonElement | undefined {
    return Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find((element) => element.textContent?.trim() === label);
  }

  async function render(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function sampleBooking(startOffset: number, endOffset: number): BookingDto {
    const minutesFromNow = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
    return {
      id: 'booking-a', boxId: 'box-a', boxLabel: 'Locker A', locationId: 'location-a',
      locationName: 'Campus Locker', mode: 'COOLING', status: 'BOOKED',
      startTime: minutesFromNow(startOffset), endTime: minutesFromNow(endOffset), durationMin: 30,
    };
  }
});
