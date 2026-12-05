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
      vi.advanceTimersByTime(30_000);
      expect(boxSamples).toHaveBeenCalledTimes(2);
      expect(boxSamples.mock.calls[1][0]).toBe('box-a');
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
        boxes: [{ id: 'box-a', label: 'Box 1', status: 'OFFLINE', reading: null }],
      }],
    };
    fixture.detectChanges();
    http.expectOne(`${api}/partner/overview`).flush(overview);
    http.expectOne(`${api}/partner/boxes/box-a/booking`).flush({
      id: 'booking-a', status: 'OVERDUE', mode: 'COOLING',
      startTime: '2026-11-15T04:00:00Z', endTime: '2026-11-15T05:00:00Z',
    });
    http.expectOne((request) => request.url === `${api}/partner/boxes/box-a/samples`).flush([
      { ts: new Date(Date.now() - 60_000).toISOString(), temperatureC: 4, humidityPct: 51 },
      { ts: new Date(Date.now() - 30_000).toISOString(), temperatureC: 5, humidityPct: 52 },
    ]);
    fixture.detectChanges();
    expect(view.querySelector('.locker-detail h2')?.textContent).toContain('Locker 1');
    expect([...view.querySelectorAll('.locker-detail dt')].map((item) => item.textContent?.trim())).toEqual(['Door status', 'Contains package', 'Temperature', 'Humidity', 'Booking ID', 'Customer name', 'Started at', 'Ends at', 'Remaining time', 'Is for delivery']);
    expect([...view.querySelectorAll('.locker-detail__actions button')].map((item) => item.textContent?.trim())).toEqual(['Force unlock', 'Deactivate']);
    expect(view.textContent).toContain('booking-a');
    expect(view.querySelector('.locker-tile')).toBeNull();
    expect(view.querySelector('.locker-overview .locker-summary')).not.toBeNull();
    expect(view.querySelector('.locker-detail')).not.toBeNull();
    expect(view.querySelectorAll('.sensor-chart__line')).toHaveLength(2);
    expect(view.textContent).toContain('High 5.0°C');
    expect(view.textContent).toContain('High 52.0%');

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
});
