import { Component } from '@angular/core';
import { Button } from '../../components/button/button';
import { ProfileCard } from '../../components/profile-card/profile-card';
import { SupportLink } from '../../components/support-link/support-link';

@Component({
  selector: 'app-profile',
  imports: [Button, ProfileCard, SupportLink],
  templateUrl: './profile.html',
  styleUrl: './profile.scss',
})
export class Profile {
  readonly user = {
    name: 'John Doe',
    email: 'john.doe@gmail.com',
    phone: '+62 812-3456-7890',
    avatarUrl: null,
  };
}
