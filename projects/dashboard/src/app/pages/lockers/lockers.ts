import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LockerPreview, LockerStatus, PREVIEW_ACTIVITY, PREVIEW_LOCKERS } from '../../data/preview-data';

@Component({
  selector: 'app-lockers',
  imports: [FormsModule, RouterLink],
  templateUrl: './lockers.html',
  styleUrl: './lockers.scss',
})
export class Lockers {
  lockers: LockerPreview[] = [...PREVIEW_LOCKERS];
  readonly activity = PREVIEW_ACTIVITY.slice(0, 3);
  readonly statusOptions: Array<'All Status' | LockerStatus> = [
    'All Status', 'Available', 'Booked', 'In use', 'Offline', 'Maintenance',
  ];

  selectedLocker = this.lockers[0];
  selectedStatus: 'All Status' | LockerStatus = 'All Status';
  searchTerm = '';
  actionMessage = '';
  addLockerOpen = false;
  draftLockerId = '';
  draftType: 'Normal' | 'Cooling' = 'Normal';
  pendingAction: 'Force unlock' | 'Deactivate' | null = null;

  get filteredLockers(): LockerPreview[] {
    const query = this.searchTerm.trim().toLowerCase();
    return this.lockers.filter((locker) => {
      const matchesStatus = this.selectedStatus === 'All Status' || locker.status === this.selectedStatus;
      const matchesSearch = !query || `${locker.id} ${locker.bookingId} ${locker.customer}`.toLowerCase().includes(query);
      return matchesStatus && matchesSearch;
    });
  }

  selectLocker(locker: LockerPreview): void {
    this.selectedLocker = locker;
    this.actionMessage = '';
  }

  confirmAction(): void {
    if (!this.pendingAction) return;
    this.actionMessage = `${this.pendingAction} is a preview action. No locker command was sent.`;
    this.pendingAction = null;
  }

  addLocker(): void {
    const id = this.draftLockerId.trim().toUpperCase();
    if (!id || this.lockers.some((locker) => locker.id === id)) return;

    const locker: LockerPreview = {
      id,
      location: 'Central Park Mall',
      type: this.draftType,
      status: 'Available',
      temperature: this.draftType === 'Cooling' ? '5°C' : '24°C',
      humidity: this.draftType === 'Cooling' ? '90%' : '50%',
      bookingId: '',
      customer: '',
      startedAt: new Date(),
      endsAt: new Date(),
      delivery: false,
    };
    this.lockers = [...this.lockers, locker];
    this.selectedLocker = locker;
    this.draftLockerId = '';
    this.addLockerOpen = false;
    this.actionMessage = `${id} was added to this local preview.`;
  }

  formatDate(date: Date): string {
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date);
  }
}
