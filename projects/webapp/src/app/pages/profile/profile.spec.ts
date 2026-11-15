import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Profile } from './profile';
import { AuthService } from '../../core/services/auth.service';
import { of } from 'rxjs';

describe('Profile', () => {
  let component: Profile;
  let fixture: ComponentFixture<Profile>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Profile],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { currentUser$: of(null), signOut: () => Promise.resolve() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Profile);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('keeps the Help & Support heading and close button outside the scrolling content', () => {
    fixture.detectChanges();
    const view = fixture.nativeElement as HTMLElement;
    view.querySelector<HTMLButtonElement>('app-support-link button')!.click();
    fixture.detectChanges();

    const dialog = view.querySelector('.profile-dialog--support')!;
    const body = dialog.querySelector('.profile-support__body')!;
    expect(body.querySelector('article')).not.toBeNull();
    expect(body.querySelector('button')).toBeNull();
    dialog.querySelector<HTMLButtonElement>('.profile-dialog__close')!.click();
    fixture.detectChanges();
    expect(view.querySelector('[role="dialog"]')).toBeNull();
  });
});
