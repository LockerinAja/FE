import { Component, EventEmitter, Input, Output } from '@angular/core';
import { Avatar } from '../avatar/avatar';
import { Button } from '../button/button';

@Component({
  selector: 'app-profile-card',
  imports: [Avatar, Button],
  templateUrl: './profile-card.html',
  styleUrl: './profile-card.scss',
})
export class ProfileCard {
  @Input() name = 'John Doe';
  @Input() email = 'john.doe@gmail.com';
  @Input() phone = '+62 812-3456-7890';
  @Input() avatarUrl: string | null = null;

  @Output() edit = new EventEmitter<void>();
}
