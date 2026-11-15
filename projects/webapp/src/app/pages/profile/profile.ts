import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Button } from '../../components/button/button';
import { ProfileCard } from '../../components/profile-card/profile-card';
import { SupportLink } from '../../components/support-link/support-link';
import { AuthService } from '../../core/services/auth.service';
import { ProfileStore } from '../../services/profile-store';

@Component({
  selector: 'app-profile',
  imports: [Button, ProfileCard, SupportLink],
  templateUrl: './profile.html',
  styleUrl: './profile.scss',
})
export class Profile {
  readonly profileStore = inject(ProfileStore);
  readonly user = this.profileStore.profile;
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  helpOpen = false;
  signOutNoticeOpen = false;
  isSigningOut = false;
  signOutError = '';

  async signOut(): Promise<void> {
    if (this.isSigningOut) return;

    this.isSigningOut = true;
    this.signOutError = '';
    try {
      await this.authService.signOut();
      await this.router.navigate(['/login'], { replaceUrl: true });
    } catch (error) {
      console.error('Could not sign out:', error);
      this.signOutError = 'Could not log out right now. Check your connection and try again.';
    } finally {
      this.isSigningOut = false;
    }
  }
}
