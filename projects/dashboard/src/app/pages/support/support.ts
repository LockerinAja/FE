import { Component } from '@angular/core';

@Component({
  selector: 'app-support',
  templateUrl: './support.html',
  styleUrl: './support.scss',
})
export class Support {
  readonly faqs = [
    { question: 'How do I add a locker to my location?', answer: 'Locker registration is not exposed in the current partner API contract. Ask your ChillPod administrator to provision a locker.' },
    { question: 'Why is a locker showing as offline?', answer: 'An offline status means the locker has not reported a recent connection. Check its power and network connection, then contact support if it stays offline.' },
    { question: 'How do I review a booking?', answer: 'Open Bookings and search by booking ID, locker label, or location. The backend contract does not include customer identity.' },
    { question: 'When are partner payouts processed?', answer: 'The backend contract does not currently include earnings, payout schedules, or reconciliation data.' },
  ];

  expandedFaq = 0;
}
