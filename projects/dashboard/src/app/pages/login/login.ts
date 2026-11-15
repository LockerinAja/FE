import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { BrandLogo } from 'shared';
import { PartnerApiService } from '../../core/services/partner-api.service';
import { PartnerAuthService } from '../../core/services/partner-auth.service';

@Component({
  selector: 'app-partner-login',
  imports: [BrandLogo, FormsModule, RouterLink],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class PartnerLogin implements OnInit {
  email = '';
  password = '';
  isSubmitting = false;
  errorMessage = '';
  noticeMessage = '';

  constructor(
    private readonly auth: PartnerAuthService,
    private readonly api: PartnerApiService,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
  ) {}

  ngOnInit(): void {
    const reason = this.route.snapshot.queryParamMap.get('reason');
    if (reason === 'not-partner') this.errorMessage = 'Akun ini belum memiliki akses partner. Hubungi administrator ChillPod untuk mengaktifkannya.';
    if (reason === 'session') this.noticeMessage = 'Sesi berakhir. Silakan masuk kembali.';
    if (reason === 'backend') this.noticeMessage = 'Akses partner belum dapat diverifikasi. Periksa koneksi backend, lalu coba lagi.';
    if (!reason) void this.redirectExistingPartner();
  }

  private async redirectExistingPartner(): Promise<void> {
    try {
      if (!(await this.auth.getAccessToken())) return;
      const me = await firstValueFrom(this.api.me());
      if (me.role.toUpperCase() === 'PARTNER') await this.router.navigateByUrl('/dashboard/overview');
    } catch {
      // Keep the sign-in form available if an old or expired session cannot be verified.
    }
  }

  async submit(): Promise<void> {
    this.errorMessage = '';
    this.noticeMessage = '';
    this.isSubmitting = true;
    try {
      await this.auth.signIn(this.email.trim(), this.password);
      const me = await firstValueFrom(this.api.me());
      if (me.role.toUpperCase() !== 'PARTNER') {
        this.errorMessage = 'Login berhasil, tetapi akun ini belum memiliki akses partner. Hubungi administrator ChillPod.';
        return;
      }
      await this.router.navigateByUrl('/dashboard/overview');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'TimeoutError') {
        this.errorMessage = 'Permintaan login melewati batas waktu. Periksa koneksi internet lalu coba lagi.';
      } else if (typeof error === 'object' && error !== null && 'status' in error) {
        const status = Number((error as { status: unknown }).status);
        this.errorMessage = status === 401
          ? 'Email atau password salah, atau sesi belum terkonfirmasi.'
          : status === 0 || status >= 500
            ? 'Backend belum bisa dihubungi. Coba lagi beberapa saat.'
            : 'Login gagal. Periksa data akun dan coba lagi.';
      } else {
        const message = error instanceof Error ? error.message : '';
        this.errorMessage = message || 'Login gagal. Periksa email dan password lalu coba lagi.';
      }
    } finally {
      this.isSubmitting = false;
    }
  }
}
