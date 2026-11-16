import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { ApiStreamEvent } from 'shared';
import { App } from './app';
import { CustomerLiveService } from './core/services/customer-live.service';

describe('App', () => {
  let stream: Subject<ApiStreamEvent>;

  beforeEach(async () => {
    stream = new Subject();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        { provide: CustomerLiveService, useValue: { connect: () => stream } },
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('removes old PIN entries when the app starts', () => {
    sessionStorage.setItem('chillpod:locker-pin:booking-a', 'locker-pin');
    sessionStorage.setItem('chillpod:courier-pin:booking-a', 'courier-pin');
    sessionStorage.setItem('other-session-data', 'keep');
    try {
      TestBed.createComponent(App);
      expect(sessionStorage.getItem('chillpod:locker-pin:booking-a')).toBeNull();
      expect(sessionStorage.getItem('chillpod:courier-pin:booking-a')).toBeNull();
      expect(sessionStorage.getItem('other-session-data')).toBe('keep');
    } finally {
      sessionStorage.removeItem('chillpod:locker-pin:booking-a');
      sessionStorage.removeItem('chillpod:courier-pin:booking-a');
      sessionStorage.removeItem('other-session-data');
    }
  });

  it('should keep the welcome page outside the authenticated app shell', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-header')).toBeNull();
    expect(compiled.querySelector('router-outlet')).not.toBeNull();
  });

  it('shows customer notifications in the booking shell and closes the stream on exit', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.componentInstance.showHeader.set(true);
    fixture.detectChanges();
    expect(stream.observed).toBe(true);
    stream.next({ type: 'notification', data: { type: 'DELIVERY_DETECTED' } });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('A delivery was detected in your locker.');

    fixture.componentInstance.showHeader.set(false);
    await fixture.whenStable();
    expect(stream.observed).toBe(false);
    expect(fixture.nativeElement.textContent).not.toContain('A delivery was detected in your locker.');
  });
});
