import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-avatar',
  templateUrl: './avatar.html',
  styleUrl: './avatar.scss',
})
export class Avatar {
  @Input() name = 'User';
  @Input() size: 'small' | 'medium' | 'large' = 'medium';

  private imageSource: string | null = null;
  imageFailed = false;

  @Input()
  set src(value: string | null) {
    this.imageSource = value;
    this.imageFailed = false;
  }

  get src(): string | null {
    return this.imageSource;
  }

  get initials(): string {
    const words = this.name.trim().split(/\s+/).filter(Boolean);
    return words.length > 1
      ? `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase()
      : (words[0]?.slice(0, 2) || 'U').toUpperCase();
  }

  onImageError(): void {
    this.imageFailed = true;
  }
}
