import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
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
  let turnOffCooler: ReturnType<typeof vi.fn>;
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
    boxStream = vi.fn((_id: string, onStatus: (status: StreamStatus) => void) => {
      onStatus('connected');
      return boxEvents;
    });
    await TestBed.configureTestingModule({
      imports: [Booking],
      providers: [
        provideRouter([]),
        { provide: ApiService, useValue: {
          getMyBookings: () => of(backendBooking ? [backendBooking] : []),
          getBooking: () => of(backendBooking),
          cancelBooking,
          turnOffCooler,
        } },
        { provide: AuthService, useValue: { ensureSession: () => Promise.resolve() } },
        { provide: CustomerLiveService, useValue: { events$: userEvents, status$: of('connected'), boxStream } },
      ],
    }).compileComponents();

  });

  it('should create', () => {
    expect(TestBed.createComponent(Booking).componentInstance).toBeTruthy();
  });

  it('offers booking guidance when there is no reservation and removes it once a booking exists', async () => {
    fixture = TestBed.createComponent(Booking);
    fixture.detectChanges();
    expect(button('Need Help?')).toBeUndefined();
    await render();

    button('Need Help?')!.click();
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog.textContent).toContain('Book a locker from Home to get started.');
    expect(dialog.querySelector('a')).toBeNull();

    backendBooking = sampleBooking(30, 60);
    userEvents.next({ type: 'booking_status', data: { bookingId: 'booking-a', status: 'BOOKED' } });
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
    boxEvents.next({ type: 'reading', data: { temperatureC: 4, humidityPct: 51 } });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('4 °C');
    expect(fixture.nativeElement.textContent).toContain('51%');

    button('Turn cooler off')!.click();
    fixture.detectChanges();
    expect(turnOffCooler).toHaveBeenCalledExactlyOnceWith('booking-a');
    expect(fixture.nativeElement.textContent).toContain('Waiting for the result');
    expect(button('Open Locker')!.disabled).toBe(true);

    backendBooking = { ...backendBooking, coolerSuppressed: true };
    userEvents.next({ type: 'command_result', data: { commandId: 'cooler-a', state: 'SUCCESS' } });
    await render();
    expect(fixture.nativeElement.textContent).toContain('The cooler was turned off.');
    expect(button('Turn cooler off')).toBeUndefined();
    expect(button('Open Locker')!.disabled).toBe(false);

    backendBooking = { ...backendBooking, status: 'COMPLETED' };
    userEvents.next({ type: 'booking_status', data: { bookingId: 'booking-a', status: 'COMPLETED' } });
    await render();
    expect(boxEvents.observed).toBe(false);
    expect(fixture.nativeElement.textContent).not.toContain('Locker readings');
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
