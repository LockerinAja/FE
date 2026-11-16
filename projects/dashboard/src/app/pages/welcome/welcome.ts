import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BrandLogo } from 'shared';

@Component({
  selector: 'app-welcome',
  imports: [BrandLogo, RouterLink],
  templateUrl: './welcome.html',
  styleUrl: './welcome.scss',
})
export class Welcome {
  dismissOnBackdropClick(event: MouseEvent, dialog: HTMLDialogElement): void {
    if (event.target !== dialog) return;

    const { left, top, right, bottom } = dialog.getBoundingClientRect();
    const { clientX, clientY } = event;
    if (clientX < left || clientX >= right || clientY < top || clientY >= bottom) {
      dialog.close();
    }
  }
}
