import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { BrandLogo } from '../../components/brand-logo/brand-logo';

@Component({
  selector: 'app-welcome',
  imports: [BrandLogo, FormsModule, RouterLink],
  templateUrl: './welcome.html',
  styleUrl: './welcome.scss',
})
export class Welcome {
  partnerFormOpen = false;
  bookingInfoOpen = false;
  applicationSent = false;

  submitPartnerForm(): void {
    this.applicationSent = true;
  }

  closePartnerForm(): void {
    this.partnerFormOpen = false;
    this.applicationSent = false;
  }
}
