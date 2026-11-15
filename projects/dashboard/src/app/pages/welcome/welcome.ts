import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BrandLogo } from 'shared';

@Component({
  selector: 'app-welcome',
  imports: [BrandLogo, RouterLink],
  templateUrl: './welcome.html',
  styleUrl: './welcome.scss',
})
export class Welcome {}
