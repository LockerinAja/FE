import { Injectable, inject, signal } from '@angular/core';
import { AuthService } from '../core/services/auth.service';

export interface UserProfilePreview {
  email: string | null;
}

@Injectable({ providedIn: 'root' })
export class ProfileStore {
  private readonly authService = inject(AuthService);
  private readonly profileState = signal<UserProfilePreview>({ email: null });

  readonly profile = this.profileState.asReadonly();

  constructor() {
    this.authService.currentUser$.subscribe((user) => {
      this.profileState.set({ email: user?.email ?? null });
    });
  }
}
