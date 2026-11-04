import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'app-support-link',
  templateUrl: './support-link.html',
  styleUrl: './support-link.scss',
})
export class SupportLink {
  @Input() label = 'Help & Support';

  @Output() activate = new EventEmitter<void>();
}
