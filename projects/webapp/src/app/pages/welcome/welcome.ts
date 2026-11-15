import { ChangeDetectorRef, Component, inject } from '@angular/core';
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
  requestStatus = '';
  confirmationPending = false;
  isResendingConfirmation = false;

  private readonly authService = inject(AuthService);
  private readonly apiService = inject(ApiService);
  private readonly changeDetector = inject(ChangeDetectorRef);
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

    const isSigningUp = this.isSigningUp;
    this.isSubmitting = true;
    this.error = '';
    this.message = '';
    this.requestStatus = 'Checking the current session…';

    try {
      this.pendingGuestAccessToken ??= await this.authService.getAnonymousAccessToken();

      if (isSigningUp) {
        this.requestStatus = 'Sending your account request and confirmation email…';
        const result = await this.authService.signUp(
          this.email.trim(),
          this.password,
          this.loginRedirectUrl(),
        );
        if (!result.session) {
          this.confirmationPending = true;
          return;
        }
      } else {
        this.requestStatus = 'Signing in…';
        await this.authService.signIn(this.email.trim(), this.password);
      }

      this.requestStatus = 'Checking for a guest booking to sync…';
      if (!(await this.mergeGuestBookings())) return;
      this.confirmationPending = false;
      await this.router.navigate(['/home']);
    } catch (error) {
      console.error('Customer authentication failed:', error);
      this.error = error instanceof Error ? error.message : 'Unable to sign in. Please try again.';
      if (/timed out/i.test(this.error)) {
        this.confirmationPending = isSigningUp;
        this.error = isSigningUp
          ? 'No response from the email service. Check your inbox before trying again; your account may already exist.'
          : 'Sign-in timed out. Check your connection and try again.';
      }
    } finally {
      this.isSubmitting = false;
      this.requestStatus = '';
      this.changeDetector.markForCheck();
    }
  }

  async resendConfirmationEmail(): Promise<void> {
    if (this.isResendingConfirmation) return;
    if (!this.email.trim()) {
      this.error = 'Enter your email address first.';
      return;
    }

    this.isResendingConfirmation = true;
    this.error = '';
    this.message = '';
    this.requestStatus = 'Requesting another confirmation email…';
    try {
      await this.authService.resendSignupConfirmation(this.email.trim(), this.loginRedirectUrl());
      this.message = 'If this sign-up is still pending, a new confirmation email has been sent. Check your inbox and spam folder.';
    } catch (error) {
      console.error('Could not resend the account confirmation email:', error);
      const detail = error instanceof Error ? error.message : '';
      this.error = /timed out/i.test(detail)
        ? 'The email service did not respond. Check your inbox before retrying.'
        : /rate.?limit|too many|429/i.test(detail)
          ? 'Too many email requests. Wait a minute before trying again.'
          : detail || 'Could not resend the confirmation email. Please try again later.';
    } finally {
      this.isResendingConfirmation = false;
      this.requestStatus = '';
      this.changeDetector.markForCheck();
    }
  }

  switchAuthMode(): void {
    if (this.isSubmitting || this.isResendingConfirmation) return;
    this.isSigningUp = !this.isSigningUp;
    this.error = '';
    this.message = '';
    this.requestStatus = '';
  }

  continueToSignIn(): void {
    this.confirmationPending = false;
    this.isSigningUp = false;
    this.error = '';
    this.message = '';
    this.requestStatus = '';
  }

  async retryBookingSync(): Promise<void> {
    if (this.isSubmitting) return;

    this.isSubmitting = true;
    this.error = '';
    this.requestStatus = 'Syncing your guest booking…';
    try {
      if (await this.mergeGuestBookings()) {
        await this.router.navigate(['/home']);
      }
    } finally {
      this.isSubmitting = false;
      this.requestStatus = '';
      this.changeDetector.markForCheck();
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

  private loginRedirectUrl(): string {
    return new URL('/login', window.location.origin).toString();
  }
}
