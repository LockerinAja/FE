import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BrandLogo } from 'shared';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-welcome',
  imports: [BrandLogo, FormsModule, RouterLink],
  templateUrl: './welcome.html',
  styleUrl: './welcome.scss',
})
export class Welcome implements OnInit {
  readonly isLoginPage: boolean;

  isSigningUp = false;
  isSubmitting = false;
  email = '';
  password = '';
  message = '';
  error = '';

  private readonly authService = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  constructor() {
    this.isLoginPage = this.route.snapshot.data['login'] === true;
  }

  async ngOnInit(): Promise<void> {
    if (this.isLoginPage && await this.authService.getAccessToken()) {
      await this.router.navigate(['/home'], { replaceUrl: true });
    }
  }

  async submit(): Promise<void> {
    if (this.isSubmitting) return;

    this.isSubmitting = true;
    this.error = '';
    this.message = '';

    try {
      if (this.isSigningUp) {
        const result = await this.authService.signUp(this.email.trim(), this.password);
        if (!result.session) {
          this.message = 'Check your email to confirm your account, then sign in.';
          return;
        }
      } else {
        await this.authService.signIn(this.email.trim(), this.password);
      }

      await this.router.navigate(['/home']);
    } catch (error) {
      console.error('Customer authentication failed:', error);
      this.error = error instanceof Error ? error.message : 'Unable to sign in. Please try again.';
    } finally {
      this.isSubmitting = false;
    }
  }
}
