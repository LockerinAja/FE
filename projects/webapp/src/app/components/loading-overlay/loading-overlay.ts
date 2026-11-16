import { AfterViewInit, Component, ElementRef, input, OnDestroy, ViewChild } from '@angular/core';

@Component({
  selector: 'app-loading-overlay',
  template: `
    <dialog #dialog class="loading-dialog" [attr.aria-label]="label()" (cancel)="$event.preventDefault()">
      <div class="loading-status" role="status">
        <span class="spinner" aria-hidden="true"></span>
        <span>{{ label() }}</span>
      </div>
    </dialog>
  `,
  styles: `
    .loading-dialog {
      position: fixed;
      inset: 0;
      width: 100%;
      height: 100%;
      max-width: none;
      max-height: none;
      margin: 0;
      padding: 0;
      border: 0;
      background: transparent;
      color: #fff;
    }

    .loading-dialog[open] {
      display: grid;
      place-items: center;
    }

    .loading-dialog::backdrop {
      background: rgb(18 31 52 / 62%);
    }

    .loading-status {
      display: grid;
      justify-items: center;
      gap: 12px;
      padding: 16px;
      font-size: 14px;
      font-weight: 600;
      text-align: center;
    }

    .spinner {
      width: 36px;
      height: 36px;
      border: 3px solid rgb(255 255 255 / 35%);
      border-top-color: currentColor;
      border-right-color: currentColor;
      border-radius: 50%;
      animation: spin 800ms linear infinite;
    }

    @keyframes spin {
      to { transform: rotate(1turn); }
    }

    @media (prefers-reduced-motion: reduce) {
      .spinner { animation-duration: 1600ms; }
    }
  `,
})
export class LoadingOverlay implements AfterViewInit, OnDestroy {
  readonly label = input.required<string>();
  @ViewChild('dialog', { static: true }) private dialog!: ElementRef<HTMLDialogElement>;

  ngAfterViewInit(): void {
    this.dialog.nativeElement.showModal?.();
  }

  ngOnDestroy(): void {
    this.dialog?.nativeElement.close?.();
  }
}
