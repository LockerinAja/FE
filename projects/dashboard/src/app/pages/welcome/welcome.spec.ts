import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { Welcome } from './welcome';

describe('Dashboard welcome', () => {
  it('makes Partner sign-in the main action and provides onboarding instructions', () => {
    TestBed.configureTestingModule({ imports: [Welcome], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(Welcome);
    fixture.detectChanges();
    const view = fixture.nativeElement as HTMLElement;
    const links = view.querySelectorAll('a');
    expect(links).toHaveLength(1);
    expect(links[0].textContent?.trim()).toBe('Sign in');
    expect(links[0].getAttribute('href')).toBe('/login');
    expect(view.textContent).toContain('Want to host your own ChillPod?');
    const partnerButton = view.querySelector<HTMLButtonElement>('.welcome-card__partnership button')!;
    const dialog = view.querySelector('dialog')!;
    const openDialog = vi.fn();
    dialog.showModal = openDialog;
    expect(partnerButton.textContent?.trim()).toBe('Become our partner');
    partnerButton.click();
    expect(openDialog).toHaveBeenCalledOnce();
    expect(dialog.querySelector('p')?.textContent).toBe('Contact ChillPod to request a Partner account for your location.');
    expect(dialog.querySelector('button')).toBeNull();
    expect(view.querySelector('.welcome-page__brand .brand--compact')).toBeNull();
  });

  it('dismisses the dialog only when the user clicks outside its bounds', () => {
    TestBed.configureTestingModule({ imports: [Welcome], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(Welcome);
    fixture.detectChanges();
    const dialog = (fixture.nativeElement as HTMLElement).querySelector('dialog')!;
    const closeDialog = vi.fn();
    dialog.close = closeDialog;
    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue(new DOMRect(25, 25, 250, 100));

    dialog.dispatchEvent(new MouseEvent('click', { clientX: 30, clientY: 30 }));
    expect(closeDialog).not.toHaveBeenCalled();

    dialog.dispatchEvent(new MouseEvent('click', { clientX: 15, clientY: 30 }));
    expect(closeDialog).toHaveBeenCalledOnce();
  });
});
