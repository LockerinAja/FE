import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { BrandLogo } from 'shared';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-welcome',
  imports: [BrandLogo, FormsModule, RouterLink],
  templateUrl: './welcome.html',
  styleUrl: './welcome.scss',
})
export class Welcome {
  readonly isLoginPage: boolean;

  isSigningUp = false;
  isSubmitting = false;
  email = '';
  password = '';
  message = '';
  error = '';

  private readonly authService = inject(AuthService);
  private readonly apiService = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private pendingGuestAccessToken: string | null = null;

  get hasPendingGuestBookingSync(): boolean {
    return this.pendingGuestAccessToken !== null;
  }

  constructor() {
    this.isLoginPage = this.route.snapshot.data['login'] === true;
  }

  async submit(): Promise<void> {
    if (this.isSubmitting) return;

    this.isSubmitting = true;
    this.error = '';
    this.message = '';

    try {
      this.pendingGuestAccessToken ??= await this.authService.getAnonymousAccessToken();

      if (this.isSigningUp) {
        const result = await this.authService.signUp(this.email.trim(), this.password);
        if (!result.session) {
          this.message = 'Check your email to confirm your account, then sign in.';
          return;
        }
      } else {
        await this.authService.signIn(this.email.trim(), this.password);
      }

      if (!(await this.mergeGuestBookings())) return;
      await this.router.navigate(['/home']);
    } catch (error) {
      console.error('Customer authentication failed:', error);
      this.error = error instanceof Error ? error.message : 'Unable to sign in. Please try again.';
    } finally {
      this.isSubmitting = false;
    }
  }

  async retryBookingSync(): Promise<void> {
    if (this.isSubmitting) return;

    this.isSubmitting = true;
    this.error = '';
    try {
      if (await this.mergeGuestBookings()) {
        await this.router.navigate(['/home']);
      }
    } finally {
      this.isSubmitting = false;
    }
  }

  private async mergeGuestBookings(): Promise<boolean> {
    const guestAccessToken = this.pendingGuestAccessToken;
    if (!guestAccessToken) return true;

    try {
      await firstValueFrom(this.apiService.mergeGuestBookings(guestAccessToken));
      this.pendingGuestAccessToken = null;
      return true;
    } catch (error) {
      console.error('Failed to move guest bookings into the signed-in account:', error);
      this.error = 'You are signed in, but your previous guest booking could not be synced. Try booking sync again before continuing.';
      return false;
    }
  }
}
