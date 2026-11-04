import { Component, EventEmitter, Input, Output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Avatar } from '../avatar/avatar';

@Component({
  selector: 'app-header',
  imports: [Avatar, RouterLink],
  templateUrl: './header.html',
  styleUrl: './header.scss',
})
export class Header {
  @Input() userName = 'John Doe';
  @Input() avatarUrl: string | null = null;

  @Output() menuClick = new EventEmitter<void>();
  @Output() profileClick = new EventEmitter<void>();
}
