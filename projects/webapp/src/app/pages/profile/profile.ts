import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Button } from '../../components/button/button';
import { ProfileCard } from '../../components/profile-card/profile-card';
import { SupportLink } from '../../components/support-link/support-link';
import { AuthService } from '../../core/services/auth.service';
import { ProfileStore } from '../../services/profile-store';

@Component({
  selector: 'app-profile',
  imports: [Button, FormsModule, ProfileCard, SupportLink],
  templateUrl: './profile.html',
  styleUrl: './profile.scss',
})
export class Profile {
  readonly profileStore = inject(ProfileStore);
  readonly user = this.profileStore.profile;
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  editOpen = false;
  helpOpen = false;
  signOutNoticeOpen = false;
  draftName = '';
  draftEmail = '';
  draftPhone = '';
  isSigningOut = false;
  signOutError = '';

  openEditProfile(): void {
    const user = this.user();
    this.draftName = user.name;
    this.draftEmail = user.email;
    this.draftPhone = user.phone;
    this.editOpen = true;
  }

  saveProfile(): void {
    this.profileStore.updateProfile({
      name: this.draftName.trim(),
      email: this.draftEmail.trim(),
      phone: this.draftPhone.trim(),
    });
    this.editOpen = false;
  }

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
