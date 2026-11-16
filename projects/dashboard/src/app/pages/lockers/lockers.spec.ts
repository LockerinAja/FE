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
  it('updates the lock and in-use icons from device readings and box status events', () => {
    const events = new Subject<PartnerStreamEvent>();
    TestBed.configureTestingModule({
      imports: [Lockers],
      providers: [{ provide: PartnerApiService, useValue: {
        overview: () => of({ locations: [{ id: 'campus', boxes: [{ id: 'box-a', label: 'Box 1', status: 'OFFLINE', reading: null }] }] }),
        boxBooking: () => of(null),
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

  it.each([
    { status: 'AVAILABLE', label: 'Set maintenance', enabled: true },
    { status: 'MAINTENANCE', label: 'Clear maintenance', enabled: false },
  ])('sends the contract payload for $label', ({ status, label, enabled }) => {
    TestBed.configureTestingModule({
      imports: [Lockers],
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: PartnerAuthService, useValue: {} },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const api = environment.apiUrl;
    const fixture = TestBed.createComponent(Lockers);
    const view = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne(`${api}/partner/overview`).flush({
      locations: [{ id: 'location-a', name: 'Campus Locker', boxes: [{ id: 'box-a', label: 'Locker A', status, reading: null }] }],
    });
    http.expectOne(`${api}/partner/boxes/box-a/booking`).flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();
    [...view.querySelectorAll('button')].find((button) => button.textContent?.trim() === label)!.click();
    fixture.detectChanges();

    const endpoint = `${api}/partner/boxes/box-a/maintenance`;
    http.expectNone(endpoint);
    [...view.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Send command')!.click();
    const request = http.expectOne({ url: endpoint, method: 'POST' });
    expect(request.request.body).toEqual({ enabled });
    request.flush({ code: 'device_offline' }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(view.querySelector('[role="status"]')?.textContent).toContain('The locker is offline.');
    http.verify();
  });

  it('shows booking details, handles 204, and confirms an offline reset through the command status API', async () => {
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
        boxes: [{ id: 'box-a', label: 'Locker A', status: 'OFFLINE', reading: null }],
      }],
    };
    fixture.detectChanges();
    http.expectOne(`${api}/partner/overview`).flush(overview);
    http.expectOne(`${api}/partner/boxes/box-a/booking`).flush({
      id: 'booking-a', status: 'OVERDUE', mode: 'COOLING',
      startTime: '2026-11-15T04:00:00Z', endTime: '2026-11-15T05:00:00Z',
    });
    fixture.detectChanges();
    expect(view.textContent).toContain('Overdue · Cooling');
    expect(view.textContent).toContain('booking-a');

    const reset = [...view.querySelectorAll('button')].find((button) => button.textContent === 'Reset')!;
    expect(reset.disabled).toBe(false);
    vi.useFakeTimers();
    try {
      reset.click();
      fixture.detectChanges();
      [...view.querySelectorAll('button')].find((button) => button.textContent === 'Send command')!.click();
      http.expectOne({ url: `${api}/partner/boxes/box-a/reset`, method: 'POST' }).flush(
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
      expect(view.textContent).toContain('No active booking');
      http.verify();
    } finally {
      vi.useRealTimers();
    }
  });
});
