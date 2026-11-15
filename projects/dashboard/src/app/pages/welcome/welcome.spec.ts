import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { Welcome } from './welcome';

describe('Dashboard welcome', () => {
  it('links booking to customer login and keeps partner sign-in local', () => {
    TestBed.configureTestingModule({ imports: [Welcome], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(Welcome);
    fixture.detectChanges();
    const view = fixture.nativeElement as HTMLElement;
    const [book, signIn] = view.querySelectorAll('a');
    expect(book.textContent?.trim()).toBe('Book a locker');
    expect(book.href).toBe('https://thankful-pond-051daf600.6.azurestaticapps.net/login');
    expect(signIn.getAttribute('href')).toBe('/login');
    expect(view.querySelector('.welcome-page__brand .brand--compact')).toBeNull();
  });
});
