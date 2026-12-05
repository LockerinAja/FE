import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiService } from '../../core/services/api.service';
import { ScheduleCalendar } from './schedule-calendar';

describe('Schedule calendar', () => {
  const calendar = vi.fn();
  const availability = vi.fn();

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 5, 10, 15, 0));
    calendar.mockReset();
    availability.mockReset();
    calendar.mockImplementation((_id: string, _mode: string, from: string) => of({
      online: true,
      slots: [
        { start: from, freeBoxes: 1 },
        { start: new Date(Date.parse(from) + 30 * 60_000).toISOString(), freeBoxes: 0 },
      ],
    }));
    availability.mockReturnValue(of({ available: true, freeBoxes: 1 }));
    await TestBed.configureTestingModule({ imports: [ScheduleCalendar], providers: [
      { provide: ApiService, useValue: { getCalendarAvailability: calendar, getLocationAvailability: availability } },
    ] }).compileComponents();
  });

  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('shows five days, switches to one day and selects an available local time', () => {
    const fixture = TestBed.createComponent(ScheduleCalendar);
    fixture.componentRef.setInput('locationId', 'campus');
    fixture.componentRef.setInput('mode', 'COOLING');
    fixture.componentRef.setInput('durationMin', 120);
    fixture.detectChanges();
    const view = fixture.nativeElement as HTMLElement;
    expect(view.querySelectorAll('.schedule-calendar__day')).toHaveLength(5);
    expect(calendar).toHaveBeenCalledOnce();
    expect(view.querySelectorAll('.schedule-calendar__day.is-today')).toHaveLength(1);
    expect(view.textContent).not.toContain('Each time checks the full selected duration');
    expect(view.textContent).not.toContain('Refresh');
    const free = view.querySelector<HTMLButtonElement>('.schedule-calendar__slot.is-available')!;
    expect(free).toBeTruthy();
    expect(view.querySelector<HTMLButtonElement>('.schedule-calendar__slot.is-unavailable')?.disabled).toBe(true);
    const select = vi.fn();
    fixture.componentInstance.valueChange.subscribe(select);
    free.click();
    expect(select).toHaveBeenCalledOnce();
    expect(select.mock.calls[0][0]).toMatch(/^2026-12-05T\d\d:(00|30)$/);
    [...view.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Day')!.click();
    fixture.detectChanges();
    expect(view.querySelectorAll('.schedule-calendar__day')).toHaveLength(1);
    expect(calendar).toHaveBeenCalledTimes(2);
    fixture.destroy();
  });

  it('shows offline state without presenting slots as available', () => {
    calendar.mockReturnValue(of({ online: false, slots: [] }));
    const fixture = TestBed.createComponent(ScheduleCalendar);
    fixture.componentRef.setInput('locationId', 'campus');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('This location is offline');
    expect(fixture.nativeElement.querySelector('.schedule-calendar__slot.is-available')).toBeNull();
    fixture.destroy();
  });

  it('uses the existing availability endpoint if the calendar endpoint is not deployed', () => {
    calendar.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    vi.stubGlobal('IntersectionObserver', undefined);
    const fixture = TestBed.createComponent(ScheduleCalendar);
    fixture.componentRef.setInput('locationId', 'campus');
    fixture.detectChanges();
    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    vi.advanceTimersByTime(100);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Checking visible times');
    expect(availability).toHaveBeenCalled();
    expect(availability.mock.calls.length).toBeLessThanOrEqual(48);
    expect(fixture.nativeElement.querySelector('.schedule-calendar__slot.is-available')).not.toBeNull();
    fixture.destroy();
  });
  it('clears a selected time if the returned availability says it is no longer free', () => {
    const response = new Subject<{ online: boolean; slots: { start: string; freeBoxes: number }[] }>();
    calendar.mockReturnValue(response);
    const fixture = TestBed.createComponent(ScheduleCalendar);
    fixture.componentRef.setInput('locationId', 'campus');
    fixture.detectChanges();
    const slot = fixture.componentInstance.days.flatMap((day) => day.slots).find((item) => item.selectable)!;
    const onChange = vi.fn();
    fixture.componentInstance.valueChange.subscribe(onChange);
    fixture.componentInstance.select(slot);
    expect(onChange).toHaveBeenLastCalledWith(slot.local);
    response.next({ online: true, slots: [{ start: slot.iso, freeBoxes: 0 }] });
    fixture.detectChanges();
    expect(onChange).toHaveBeenLastCalledWith('');
    expect(fixture.nativeElement.textContent).toContain('no longer available');
    fixture.destroy();
  });

  it('checks only visible slots on the legacy endpoint and does not duplicate requests', () => {
    calendar.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    let callback: IntersectionObserverCallback | undefined;
    const observed: Element[] = [];
    class ObserverStub {
      constructor(handler: IntersectionObserverCallback) { callback = handler; }
      observe(element: Element): void { observed.push(element); }
      disconnect(): void {}
    }
    vi.stubGlobal('IntersectionObserver', ObserverStub);
    const fixture = TestBed.createComponent(ScheduleCalendar);
    fixture.componentRef.setInput('locationId', 'campus');
    fixture.detectChanges();
    vi.advanceTimersByTime(1);
    const slot = fixture.componentInstance.days.flatMap((day) => day.slots).find((item) => item.selectable)!;
    const element = observed.find((item) => (item as HTMLElement).dataset['slot'] === slot.iso)!;
    expect(element).toBeTruthy();
    expect(availability).not.toHaveBeenCalled();
    const entry = { target: element, isIntersecting: true } as IntersectionObserverEntry;
    callback!([entry], {} as IntersectionObserver);
    callback!([entry], {} as IntersectionObserver);
    vi.advanceTimersByTime(100);
    fixture.detectChanges();
    expect(availability).toHaveBeenCalledExactlyOnceWith('campus', 'COOLING', slot.iso, 120);
    expect(element.classList.contains('is-available')).toBe(true);
    fixture.destroy();
  });

  it('updates visible legacy results together after the checks finish', () => {
    calendar.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    const responses = [new Subject<{ available: boolean; freeBoxes: number }>(), new Subject<{ available: boolean; freeBoxes: number }>()];
    availability.mockReturnValueOnce(responses[0]).mockReturnValueOnce(responses[1]);
    let callback: IntersectionObserverCallback | undefined;
    const observed: Element[] = [];
    class ObserverStub {
      constructor(handler: IntersectionObserverCallback) { callback = handler; }
      observe(element: Element): void { observed.push(element); }
      disconnect(): void {}
    }
    vi.stubGlobal('IntersectionObserver', ObserverStub);
    const fixture = TestBed.createComponent(ScheduleCalendar);
    fixture.componentRef.setInput('locationId', 'campus');
    fixture.detectChanges();
    vi.advanceTimersByTime(1);
    const slots = fixture.componentInstance.days.flatMap((day) => day.slots).filter((slot) => slot.selectable).slice(0, 2);
    const elements = slots.map((slot) => observed.find((item) => (item as HTMLElement).dataset['slot'] === slot.iso)!);
    callback!(elements.map((target) => ({ target, isIntersecting: true }) as IntersectionObserverEntry), {} as IntersectionObserver);
    vi.advanceTimersByTime(100);
    responses[0].next({ available: true, freeBoxes: 1 });
    responses[0].complete();
    fixture.detectChanges();
    expect(elements[0].classList.contains('is-available')).toBe(false);
    responses[1].next({ available: false, freeBoxes: 0 });
    responses[1].complete();
    fixture.detectChanges();
    expect(elements[0].classList.contains('is-available')).toBe(true);
    expect(elements[1].classList.contains('is-unavailable')).toBe(true);
    fixture.destroy();
  });

  it('discards pending legacy checks when the locker type changes', () => {
    const nextResponse = new Subject<{ online: boolean; slots: { start: string; freeBoxes: number }[] }>();
    calendar.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 404 }))).mockReturnValueOnce(nextResponse);
    const observe = vi.fn();
    class ObserverStub { observe = observe; disconnect(): void {} }
    vi.stubGlobal('IntersectionObserver', ObserverStub);
    const fixture = TestBed.createComponent(ScheduleCalendar);
    fixture.componentRef.setInput('locationId', 'campus');
    fixture.detectChanges();
    fixture.componentRef.setInput('mode', 'NORMAL');
    fixture.detectChanges();
    vi.advanceTimersByTime(1);
    expect(observe).not.toHaveBeenCalled();
    expect(availability).not.toHaveBeenCalled();
    nextResponse.error(new HttpErrorResponse({ status: 404 }));
    fixture.detectChanges();
    vi.advanceTimersByTime(1);
    expect(observe).toHaveBeenCalled();
    fixture.destroy();
  });

});
