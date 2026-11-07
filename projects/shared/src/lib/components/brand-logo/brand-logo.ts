import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-brand-logo',
  templateUrl: './brand-logo.html',
  styleUrl: './brand-logo.scss',
})
export class BrandLogo {
  @Input() compact = false;
  @Input() showCaption = false;
  @Input() caption = "Partner's Dashboard";
}
