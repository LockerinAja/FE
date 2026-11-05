import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-support',
  imports: [FormsModule],
  templateUrl: './support.html',
  styleUrl: './support.scss',
})
export class Support {
  readonly faqs = [
    { question: 'How do I add a locker to my location?', answer: 'Open My Lockers and choose Add Locker. In the live dashboard, the new locker will be registered with your location and device.' },
    { question: 'Why is a locker showing as offline?', answer: 'An offline status means the locker has not reported a recent connection. Check its power and network connection, then contact support if it stays offline.' },
    { question: 'How do I review a customer booking?', answer: 'Open Bookings and search by booking ID, locker ID, or customer name to view the reservation details.' },
    { question: 'When are partner payouts processed?', answer: 'Payout timing and reconciliation details will appear in Earnings after partner billing is connected.' },
  ];

  expandedFaq = 0;
  requestSent = false;

  submitRequest(): void {
    this.requestSent = true;
  }
}
