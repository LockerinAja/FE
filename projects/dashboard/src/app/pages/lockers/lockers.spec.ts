import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { environment } from '../../../environments/environment';
import { PartnerApiService, PartnerStreamEvent } from '../../core/services/partner-api.service';
import { PartnerAuthService } from '../../core/services/partner-auth.service';
import { Lockers } from './lockers';

describe('My Lockers', () => {
  it('refreshes actual sensor history every 30 seconds and breaks lines across missing readings', () => {
    vi.useFakeTimers();
    try {
      const now = Date.now();
      const boxSamples = vi.fn((_boxId: string, _from: string, _to: string) => of([
        { ts: new Date(now - 180_000).toISOString(), temperatureC: 4, humidityPct: 50 },
        { ts: new Date(now - 30_000).toISOString(), temperatureC: 5, humidityPct: 52 },
      ]));
      TestBed.configureTestingModule({ imports: [Lockers], providers: [{ provide: PartnerApiService, useValue: {
        overview: () => of({ locations: [{ id: 'campus', boxes: [{ id: 'box-a', label: 'Box 1', status: 'AVAILABLE', reading: null }] }] }),
        boxBooking: () => of(null), boxSamples, partnerEvents$: new Subject(),
      } }] });
      const fixture = TestBed.createComponent(Lockers);
      fixture.detectChanges();
      expect(boxSamples).toHaveBeenCalledTimes(1);
      const line = fixture.nativeElement.querySelector('.sensor-chart__line') as SVGPathElement;
      expect(line.getAttribute('d')?.match(/M/g)).toHaveLength(2);
      const gaps = fixture.nativeElement.querySelectorAll('.sensor-chart__gap-line');
      expect(gaps).toHaveLength(2);
      expect(fixture.nativeElement.querySelectorAll('.sensor-chart__gap-area')).toHaveLength(2);
      expect(gaps[0].getAttribute('d')).toMatch(/^M [\d.]+ [\d.]+ L [\d.]+ [\d.]+$/);
      expect(fixture.nativeElement.querySelector('.sensor-chart__gap-outline')).toBeNull();
      const charts = fixture.nativeElement.querySelectorAll('.sensor-chart') as NodeListOf<HTMLElement>;
      const chart = charts[0];
      const temperatureScale = [...chart.querySelectorAll('.sensor-chart__y-label')].map((label) => label.textContent?.trim());
      const humidityScale = [...charts[1].querySelectorAll('.sensor-chart__y-label')].map((label) => label.textContent?.trim());
      expect(temperatureScale).toHaveLength(5);
      expect([temperatureScale[0], temperatureScale[2], temperatureScale[4]]).toEqual(['6.0°C', '4.5°C', '3.0°C']);
      expect([humidityScale[0], humidityScale[2], humidityScale[4]]).toEqual(['53.0%', '51.0%', '49.0%']);
      const plot = chart.querySelector('.sensor-chart__plot-wrap') as HTMLElement;
      vi.spyOn(plot, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 300 } as DOMRect);
      plot.dispatchEvent(new MouseEvent('pointermove', { clientX: 12 }));
      fixture.detectChanges();
      expect(chart.querySelector('.sensor-chart__value')?.textContent?.trim()).toBe('-');
      expect(chart.querySelector('.sensor-chart__no-data')?.textContent).toContain('No data');
      expect(plot.querySelector('.sensor-chart__tooltip')?.textContent).toMatch(/\d{2}:\d{2}:\d{2}/);
      expect(plot.querySelector('.sensor-chart__crosshair')).not.toBeNull();
      expect(plot.querySelector('.sensor-chart__point')).toBeNull();
      plot.dispatchEvent(new MouseEvent('pointermove', { clientX: 0 }));
      fixture.detectChanges();
      expect(chart.querySelector('.sensor-chart__value')?.textContent?.trim()).toBe('4.0°C');
      expect(chart.querySelector('.sensor-chart__no-data')).toBeNull();
      plot.dispatchEvent(new Event('pointerleave'));
      fixture.detectChanges();
      expect(chart.querySelector('.sensor-chart__value')?.textContent?.trim()).toBe('5.0°C');
      vi.advanceTimersByTime(30_000);
      expect(boxSamples).toHaveBeenCalledTimes(2);
      expect(boxSamples.mock.calls[1][0]).toBe('box-a');
      fixture.destroy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('updates both history windows and tick spacing from one range selector', () => {
    const boxSamples = vi.fn((_boxId: string, _from: string, _to: string) => of([
      { ts: new Date(Date.now() - 30_000).toISOString(), temperatureC: 4, humidityPct: 50 },
    ]));
    TestBed.configureTestingModule({ imports: [Lockers], providers: [{ provide: PartnerApiService, useValue: {
      overview: () => of({ locations: [{ id: 'campus', boxes: [{ id: 'box-a', label: 'Box 1', status: 'AVAILABLE', reading: null }] }] }),
      boxBooking: () => of(null), boxSamples, partnerEvents$: new Subject(),
    } }] });
    const fixture = TestBed.createComponent(Lockers);
    fixture.detectChanges();
    const charts = fixture.nativeElement.querySelectorAll('.sensor-chart') as NodeListOf<HTMLElement>;
    const rangeGroup = fixture.nativeElement.querySelector('.sensor-chart__ranges') as HTMLElement;
    const buttons = rangeGroup.querySelectorAll<HTMLButtonElement>('button');
    expect(fixture.nativeElement.querySelectorAll('.sensor-chart__ranges')).toHaveLength(1);
    for (const [range, duration, tick] of [
      ['30m', 30 * 60_000, 30_000],
      ['6h', 6 * 3_600_000, 5 * 60_000],
      ['24h', 24 * 3_600_000, 30 * 60_000],
      ['3d', 3 * 24 * 3_600_000, 3_600_000],
    ] as const) {
      const previousCalls = boxSamples.mock.calls.length;
      [...buttons].find((button) => button.textContent?.trim() === range)!.click();
      fixture.detectChanges();
      expect(boxSamples.mock.calls.length - previousCalls).toBe(range === '30m' ? 0 : 1);
      const [, from, to] = boxSamples.mock.calls.at(-1)!;
      expect(Date.parse(to) - Date.parse(from)).toBe(duration);
      const tickCount = charts[0].querySelectorAll('.sensor-chart__tick').length;
      if (range === '3d') expect(tickCount).toBeLessThanOrEqual(1);
      else expect(tickCount).toBe(1);
      if (range === '3d') {
        const labels = [...charts[0].querySelectorAll('.sensor-chart__tick-label')].map((item) => item.textContent?.trim()).filter(Boolean);
        expect(labels.every((label) => label?.endsWith(':00'))).toBe(true);
      }
      expect(charts[0].textContent).not.toContain(' ticks');
      const plot = charts[0].querySelector('.sensor-chart__plot-wrap')!;
      plot.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
      fixture.detectChanges();
      const hoverTime = plot.querySelector('.sensor-chart__tooltip')?.textContent?.trim() ?? '';
      expect(hoverTime).toMatch(range === '30m' ? /\d{2}:\d{2}:\d{2}$/ : /\d{2}:\d{2}$/);
      if (range !== '30m') expect(hoverTime).not.toMatch(/\d{2}:\d{2}:\d{2}$/);
      plot.dispatchEvent(new Event('blur'));
      fixture.detectChanges();
      expect(rangeGroup.querySelector('[aria-pressed="true"]')?.textContent?.trim()).toBe(range);
      expect(charts[1].querySelectorAll('.sensor-chart__tick').length).toBe(tickCount);
    }
    expect(fixture.nativeElement.querySelector('.sensor-chart__point')).toBeNull();
    fixture.destroy();
  });

  it('starts new history on the left and shows the nearest reading on hover or keyboard', () => {
    vi.useFakeTimers();
    try {
      const now = Date.now();
      TestBed.configureTestingModule({ imports: [Lockers], providers: [{ provide: PartnerApiService, useValue: {
        overview: () => of({ locations: [{ id: 'campus', boxes: [{ id: 'box-a', label: 'Box 1', status: 'AVAILABLE', reading: null }] }] }),
        boxBooking: () => of(null),
        boxSamples: () => of([
          { ts: new Date(now - 60_000).toISOString(), temperatureC: 24.5, humidityPct: 60 },
          { ts: new Date(now - 30_000).toISOString(), temperatureC: 25, humidityPct: 62 },
        ]),
        partnerEvents$: new Subject(),
      } }] });
      const fixture = TestBed.createComponent(Lockers);
      fixture.detectChanges();
      const charts = fixture.nativeElement.querySelectorAll('.sensor-chart') as NodeListOf<HTMLElement>;
      const plot = charts[0].querySelector('.sensor-chart__plot-wrap') as HTMLElement;
      const line = plot.querySelector('.sensor-chart__line')!;
      expect(line.getAttribute('d')).toMatch(/^M 0\.00 .* L 100\.00 /);
      expect(charts[0].querySelectorAll('.sensor-chart__endpoint')).toHaveLength(2);
      expect(plot.querySelector('.sensor-chart__point')).toBeNull();
      vi.spyOn(plot, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 300 } as DOMRect);
      plot.dispatchEvent(new MouseEvent('pointermove', { clientX: 295 }));
      fixture.detectChanges();
      expect(charts[0].querySelector('.sensor-chart__value')?.textContent).toContain('25.0°C');
      expect(plot.querySelector('.sensor-chart__tooltip')?.textContent).not.toContain('°C');
      expect(plot.querySelector('.sensor-chart__crosshair')).not.toBeNull();
      expect(charts[1].querySelector('.sensor-chart__tooltip')).toBeNull();
      plot.dispatchEvent(new Event('pointerleave'));
      fixture.detectChanges();
      expect(plot.querySelector('.sensor-chart__tooltip')).toBeNull();
      plot.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
      fixture.detectChanges();
      expect(charts[0].querySelector('.sensor-chart__value')?.textContent).toContain('24.5°C');
      fixture.destroy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('updates the lock and in-use icons from device readings and box status events', () => {
    const events = new Subject<PartnerStreamEvent>();
    TestBed.configureTestingModule({
      imports: [Lockers],
      providers: [{ provide: PartnerApiService, useValue: {
        overview: () => of({ locations: [{ id: 'campus', boxes: [{ id: 'box-a', label: 'Box 1', status: 'OFFLINE', reading: null }, { id: 'box-b', label: 'Box 2', status: 'AVAILABLE', reading: null }] }] }),
        boxBooking: () => of(null),
        boxSamples: () => of([]),
        partnerEvents$: events,
      } }],
    });
    const fixture = TestBed.createComponent(Lockers);
    const view = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    const tile = view.querySelector('.locker-tile')!;
    const lockIcon = () => tile.querySelector('.locker-tile__lock');
    expect(lockIcon()).toBeNull();

    const box = { boxId: 'box-a', locationId: 'campus' };
    const reading = { ...box, locked: true, doorOpen: false, objectPresent: true };
    events.next({ type: 'reading', data: reading });
    events.next({ type: 'box_status', data: { ...box, status: 'IN_USE' } });
    fixture.detectChanges();
    expect(lockIcon()?.getAttribute('aria-label')).toBe('Locked');
    expect(tile.querySelector('[aria-label="Contains package"]')).not.toBeNull();

    events.next({ type: 'reading', data: { ...reading, locked: false, doorOpen: true } });
    fixture.detectChanges();
    expect(lockIcon()?.getAttribute('aria-label')).toBe('Unlocked');
    expect(lockIcon()?.classList.contains('locker-tile__lock--open')).toBe(true);

    events.next({ type: 'box_status', data: { ...box, status: 'OFFLINE' } });
    fixture.detectChanges();
    expect(lockIcon()?.getAttribute('aria-label')).toBe('Last reported: Unlocked');
    expect(tile.querySelector('[aria-label="Contains package"]')).toBeNull();
  });

  it('shows the requested fields and confirms deactivation through the command status API', async () => {
    TestBed.configureTestingModule({
      imports: [Lockers],
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        { provide: PartnerAuthService, useValue: {} },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const api = environment.apiUrl;
    const fixture = TestBed.createComponent(Lockers);
    const view = fixture.nativeElement as HTMLElement;
    const overview = {
      locations: [{
        id: 'location-a', name: 'Campus Locker', address: 'Campus',
        boxes: [{ id: 'box-a', label: 'Box 1', status: 'OFFLINE', reading: { temperatureC: 24.2, humidityPct: 60.4, doorOpen: false, objectPresent: false } }],
      }],
    };
    fixture.detectChanges();
    http.expectOne(`${api}/partner/overview`).flush(overview);
    http.expectOne(`${api}/partner/boxes/box-a/booking`).flush({
      id: 'booking-a', deliveryPinIssued: true, deliveryPinUsed: false, status: 'OVERDUE', mode: 'COOLING',
      startTime: '2026-11-15T04:00:00Z', endTime: '2026-11-15T05:00:00Z',
    });
    http.expectOne((request) => request.url === `${api}/partner/boxes/box-a/samples`).flush([
      { ts: new Date(Date.now() - 60_000).toISOString(), temperatureC: 4, humidityPct: 51 },
      { ts: new Date(Date.now() - 30_000).toISOString(), temperatureC: 5, humidityPct: 52 },
    ]);
    fixture.detectChanges();
    expect(view.querySelector('.locker-detail h2')?.textContent).toContain('Locker 1');
    expect([...view.querySelectorAll('.locker-detail dt')].map((item) => item.textContent?.trim())).toEqual(['Door status', 'Contains package', 'Temperature', 'Humidity', 'Booking ID', 'Started at', 'Ends at', 'Remaining time']);
    expect([...view.querySelectorAll('.locker-detail__actions button')].map((item) => item.textContent?.trim())).toEqual(['Force unlock', 'Deactivate', 'Start maintenance', 'Force complete']);
    expect(view.textContent).toContain('booking-a');
    const row = (label: string) => [...view.querySelectorAll('.locker-details-list > div')].find((item) => item.querySelector('dt')?.textContent?.trim() === label)?.querySelector('dd')?.textContent?.trim();
    expect(row('Temperature')).toBe('24.2°C');
    expect(row('Humidity')).toBe('60.4%');
    expect(view.querySelector('.locker-tile')).toBeNull();
    expect(view.querySelector('.locker-overview .locker-summary')).not.toBeNull();
    expect(view.querySelector('.locker-detail')).not.toBeNull();
    expect(view.querySelectorAll('.sensor-chart__line')).toHaveLength(2);
    expect(view.querySelectorAll('.sensor-chart__value')[0].textContent).toContain('5.0°C');
    expect(view.querySelectorAll('.sensor-chart__value')[1].textContent).toContain('52.0%');

    const deactivate = [...view.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Deactivate')!;
    expect(deactivate.disabled).toBe(false);
    vi.useFakeTimers();
    try {
      deactivate.click();
      fixture.detectChanges();
      [...view.querySelectorAll('button')].find((button) => button.textContent === 'Send command')!.click();
      http.expectOne({ url: `${api}/partner/boxes/box-a/deactivate`, method: 'POST' }).flush(
        { commandId: 'reset-a' }, { status: 202, statusText: 'Accepted' },
      );
      fixture.detectChanges();
      expect(view.textContent).toContain('Waiting for the result');
      vi.advanceTimersByTime(2_000);
      http.expectOne({ url: `${api}/commands/reset-a`, method: 'GET' }).flush({ commandId: 'reset-a', state: 'SUCCESS' });
      http.expectOne(`${api}/partner/overview`).flush(overview);
      http.expectOne(`${api}/partner/boxes/box-a/booking`).flush(null, { status: 204, statusText: 'No Content' });
      fixture.detectChanges();
      expect(view.textContent).toContain('Command completed.');
      expect(view.querySelector('.locker-detail')?.textContent).not.toContain('booking-a');
      http.verify();
    } finally {
      vi.useRealTimers();
    }
  });
  it('shows latency history and confirms the cooling and reset actions', () => {
    const events = new Subject<PartnerStreamEvent>();
    const booking = {
      id: 'booking-a', boxId: 'box-a', locationId: 'campus', mode: 'COOLING', status: 'BOOKED',
      startTime: new Date(Date.now() - 60_000).toISOString(), endTime: new Date(Date.now() + 60_000).toISOString(),
      coolerSuppressed: false,
    };
    const coolerOff = vi.fn(() => of({ commandId: 'cooler-a' }));
    const coolerOn = vi.fn(() => of({ commandId: 'cooler-on-a' }));
    const reset = vi.fn(() => of({ commandId: 'reset-a' }));
    const latency = vi.fn(() => of([{ locationId: 'campus', series: [{ ts: new Date(Date.now() - 30_000).toISOString(), rttMs: 25 }, { ts: new Date().toISOString(), rttMs: 42 }] }]));
    TestBed.configureTestingModule({ imports: [Lockers], providers: [{ provide: PartnerApiService, useValue: {
      overview: () => of({ locations: [{ id: 'campus', boxes: [{ id: 'box-a', label: 'Box 1', hasCooler: true, status: 'IN_USE', reading: { coolerOn: true } }] }] }),
      boxBooking: () => of(booking), boxSamples: () => of([]), partnerEvents$: events,
      coolerOff, coolerOn, reset, latency, getCommand: () => of({ commandId: 'pending', state: 'PENDING' }),
    } }] });
    const fixture = TestBed.createComponent(Lockers);
    fixture.detectChanges();
    const view = fixture.nativeElement as HTMLElement;
    const button = (label: string) => [...view.querySelectorAll('button')].find((item) => item.textContent?.trim() === label)!;
    expect(view.textContent).toContain('Cooler statusOn');
    button('View latency history').click();
    fixture.detectChanges();
    expect(latency).toHaveBeenCalledExactlyOnceWith('campus');
    const dialog = view.querySelector<HTMLElement>('.latency-dialog')!;
    expect(dialog.textContent).toContain('42.0 ms');
    expect(dialog.querySelector('.sensor-chart__line')?.getAttribute('d')).toContain(' L ');
    const plot = dialog.querySelector<HTMLElement>('.sensor-chart__plot-wrap')!;
    plot.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(dialog.querySelector('.sensor-chart__value')?.textContent).toContain('25.0 ms');
    view.querySelector<HTMLButtonElement>('button[aria-label="Close latency history"]')!.click();
    fixture.detectChanges();
    expect(view.querySelector('.latency-dialog')).toBeNull();
    button('Turn cooling off').click();
    fixture.detectChanges();
    expect(coolerOff).not.toHaveBeenCalled();
    expect(view.querySelector('[role="dialog"]')?.textContent).toContain('Check the device reading');
    button('Send command').click();
    expect(coolerOff).toHaveBeenCalledExactlyOnceWith('box-a');
    booking.coolerSuppressed = true;
    events.next({ type: 'command_result', data: { commandId: 'cooler-a', state: 'SUCCESS' } });
    fixture.detectChanges();
    expect(view.textContent).toContain('Cooling setting updated');
    button('Turn cooling on').click();
    fixture.detectChanges();
    button('Send command').click();
    expect(coolerOn).toHaveBeenCalledExactlyOnceWith('box-a');
    booking.coolerSuppressed = false;
    events.next({ type: 'command_result', data: { commandId: 'cooler-on-a', state: 'SUCCESS' } });
    fixture.detectChanges();
    button('Force complete').click();
    fixture.detectChanges();
    expect(view.querySelector('[role="dialog"]')?.textContent).toContain('invalidate its PINs');
    expect(reset).not.toHaveBeenCalled();
    button('Send command').click();
    expect(reset).toHaveBeenCalledExactlyOnceWith('box-a');
    events.next({ type: 'command_result', data: { commandId: 'reset-a', state: 'SUCCESS' } });
    fixture.destroy();
  });

  it('shows disabled cooling and maintenance controls for an offline locker', () => {
    const setMaintenance = vi.fn();
    const coolerOn = vi.fn();
    const coolerOff = vi.fn();
    TestBed.configureTestingModule({ imports: [Lockers], providers: [{ provide: PartnerApiService, useValue: {
      overview: () => of({ locations: [{ id: 'campus', boxes: [{ id: 'box-a', label: 'Box 1', hasCooler: true, status: 'OFFLINE', reading: { coolerOn: false } }] }] }),
      boxBooking: () => of(null), boxSamples: () => of([]), partnerEvents$: new Subject(),
      setMaintenance, coolerOn, coolerOff,
    } }] });
    const fixture = TestBed.createComponent(Lockers);
    fixture.detectChanges();
    const view = fixture.nativeElement as HTMLElement;
    for (const label of ['Start maintenance']) {
      const button = [...view.querySelectorAll('button')].find((item) => item.textContent?.trim() === label)!;
      expect(button.disabled).toBe(true);
      button.click();
    }
    expect(view.querySelector('.locker-detail__cooling')).toBeNull();
    expect(view.querySelector('[role="dialog"]')).toBeNull();
    expect(setMaintenance).not.toHaveBeenCalled();
    expect(coolerOn).not.toHaveBeenCalled();
    expect(coolerOff).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('sends maintenance changes only after confirmation', () => {
    const events = new Subject<PartnerStreamEvent>();
    let status: 'AVAILABLE' | 'MAINTENANCE' = 'AVAILABLE';
    const maintenance = vi.fn((_id: string, enabled: boolean) => of({ commandId: enabled ? 'maint-on' : 'maint-off' }));
    TestBed.configureTestingModule({ imports: [Lockers], providers: [{ provide: PartnerApiService, useValue: {
      overview: () => of({ locations: [{ id: 'campus', boxes: [{ id: 'box-a', label: 'Box 1', status, reading: null }] }] }),
      boxBooking: () => of(null), boxSamples: () => of([]), partnerEvents$: events,
      setMaintenance: maintenance, getCommand: () => of({ commandId: 'pending', state: 'PENDING' }),
    } }] });
    const fixture = TestBed.createComponent(Lockers);
    fixture.detectChanges();
    const view = fixture.nativeElement as HTMLElement;
    const button = (label: string) => [...view.querySelectorAll('button')].find((item) => item.textContent?.trim() === label)!;
    button('Start maintenance').click();
    fixture.detectChanges();
    expect(maintenance).not.toHaveBeenCalled();
    button('Send command').click();
    expect(maintenance).toHaveBeenLastCalledWith('box-a', true);
    status = 'MAINTENANCE';
    events.next({ type: 'command_result', data: { commandId: 'maint-on', state: 'SUCCESS' } });
    fixture.detectChanges();
    button('End maintenance').click();
    fixture.detectChanges();
    button('Send command').click();
    expect(maintenance).toHaveBeenLastCalledWith('box-a', false);
    events.next({ type: 'command_result', data: { commandId: 'maint-off', state: 'SUCCESS' } });
    fixture.destroy();
  });

});
