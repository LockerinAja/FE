import { Injectable, signal } from '@angular/core';

export interface UserProfilePreview {
  name: string;
  email: string;
  phone: string;
  avatarUrl: string | null;
}

@Injectable({ providedIn: 'root' })
export class ProfileStore {
  private readonly profileState = signal<UserProfilePreview>({
    name: 'John Doe',
    email: 'john.doe@gmail.com',
    phone: '+62 812-3456-7890',
    avatarUrl: null,
  });

  readonly profile = this.profileState.asReadonly();

  updateProfile(profile: Partial<UserProfilePreview>): void {
    this.profileState.update((current) => ({ ...current, ...profile }));
  }
}
