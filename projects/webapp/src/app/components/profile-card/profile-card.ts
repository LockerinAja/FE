import { Component, Input } from '@angular/core';
import { Avatar } from '../avatar/avatar';

@Component({
  selector: 'app-profile-card',
  imports: [Avatar],
  templateUrl: './profile-card.html',
  styleUrl: './profile-card.scss',
})
export class ProfileCard {
  @Input() email: string | null = null;

  get avatarName(): string {
    return this.email || 'Guest';
  }

  get profileLabel(): string {
    return this.email || 'Guest account';
  }
}
