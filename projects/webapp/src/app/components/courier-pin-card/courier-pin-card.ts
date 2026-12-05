import { Component, EventEmitter, Input, Output } from '@angular/core';
import { Button } from '../button/button';

@Component({
  selector: 'app-courier-pin-card',
  imports: [Button],
  templateUrl: './courier-pin-card.html',
  styleUrl: './courier-pin-card.scss',
})
export class CourierPinCard {
  @Input({ required: true }) pin = '';
  @Input() title = 'Courier PIN';
  @Input() tone: 'default' | 'orange' = 'default';
  @Input() note = 'Send this PIN to the driver or delivery app.';
  @Input() showShare = false;

  @Output() share = new EventEmitter<void>();
  @Output() copy = new EventEmitter<void>();
}
