import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-locations',
  imports: [FormsModule],
  templateUrl: './locations.html',
  styleUrl: './locations.scss',
})
export class Locations {
  locationName = 'Central Park Mall';
  address = 'Jl. Letjen S. Parman No. 28, Jakarta Barat';
  manager = 'Ignasius Ahmad';
  contactEmail = 'partner@maju-bersama.co.id';
  openingTime = '10:00';
  closingTime = '22:00';
  timezone = 'Asia/Jakarta (GMT+7)';
  isActive = true;
  message = '';

  saveSettings(): void {
    this.message = 'Location settings saved in this local preview.';
  }
}
