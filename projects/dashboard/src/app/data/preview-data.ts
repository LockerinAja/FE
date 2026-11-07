export type LockerStatus = 'Available' | 'Booked' | 'In use' | 'Offline' | 'Maintenance';

export interface LockerPreview {
  id: string;
  location: string;
  type: 'Normal' | 'Cooling';
  status: LockerStatus;
  temperature: string;
  humidity: string;
  bookingId: string;
  customer: string;
  startedAt: Date;
  endsAt: Date;
  delivery: boolean;
}

export interface BookingPreview {
  id: string;
  lockerId: string;
  customer: string;
  startsAt: Date;
  endsAt: Date;
  duration: string;
  type: 'Normal' | 'Cooling';
  delivery: boolean;
  status: 'Booked' | 'Delivered' | 'In use' | 'Completed';
  revenue: number;
}

const now = new Date();
const makeTime = (daysAgo: number, hour: number, minute = 0): Date => {
  const date = new Date(now);
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hour, minute, 0, 0);
  return date;
};

export const PREVIEW_LOCKERS: LockerPreview[] = [
  { id: 'CP-001', location: 'Central Park Mall', type: 'Cooling', status: 'In use', temperature: '5°C', humidity: '90%', bookingId: '#B23891', customer: 'Andi Wijaya', startedAt: makeTime(0, 10), endsAt: makeTime(0, 12), delivery: true },
  { id: 'CP-002', location: 'Central Park Mall', type: 'Cooling', status: 'Available', temperature: '5°C', humidity: '90%', bookingId: '', customer: '', startedAt: makeTime(0, 0), endsAt: makeTime(0, 0), delivery: false },
  { id: 'CP-003', location: 'Central Park Mall', type: 'Normal', status: 'Available', temperature: '24°C', humidity: '50%', bookingId: '', customer: '', startedAt: makeTime(0, 0), endsAt: makeTime(0, 0), delivery: false },
  { id: 'CP-004', location: 'Central Park Mall', type: 'Cooling', status: 'Maintenance', temperature: '5°C', humidity: '90%', bookingId: '', customer: '', startedAt: makeTime(0, 0), endsAt: makeTime(0, 0), delivery: false },
  { id: 'CP-005', location: 'Central Park Mall', type: 'Normal', status: 'In use', temperature: '24°C', humidity: '50%', bookingId: '#B23887', customer: 'Siti Rahma', startedAt: makeTime(0, 9), endsAt: makeTime(0, 13), delivery: false },
  { id: 'CP-006', location: 'Central Park Mall', type: 'Cooling', status: 'Booked', temperature: '5°C', humidity: '90%', bookingId: '#B23892', customer: 'Kevin Tan', startedAt: makeTime(0, 14), endsAt: makeTime(0, 16), delivery: true },
  { id: 'CP-007', location: 'Central Park Mall', type: 'Normal', status: 'Available', temperature: '24°C', humidity: '50%', bookingId: '', customer: '', startedAt: makeTime(0, 0), endsAt: makeTime(0, 0), delivery: false },
  { id: 'CP-008', location: 'Central Park Mall', type: 'Cooling', status: 'In use', temperature: '5°C', humidity: '90%', bookingId: '#B23885', customer: 'Nadia Putri', startedAt: makeTime(0, 8), endsAt: makeTime(0, 11), delivery: false },
  { id: 'CP-009', location: 'Central Park Mall', type: 'Normal', status: 'Booked', temperature: '24°C', humidity: '50%', bookingId: '#B23893', customer: 'Budi Santoso', startedAt: makeTime(0, 15), endsAt: makeTime(0, 18), delivery: false },
  { id: 'CP-010', location: 'Central Park Mall', type: 'Cooling', status: 'Available', temperature: '5°C', humidity: '90%', bookingId: '', customer: '', startedAt: makeTime(0, 0), endsAt: makeTime(0, 0), delivery: false },
  { id: 'CP-011', location: 'Central Park Mall', type: 'Normal', status: 'Offline', temperature: '—', humidity: '—', bookingId: '', customer: '', startedAt: makeTime(0, 0), endsAt: makeTime(0, 0), delivery: false },
  { id: 'CP-012', location: 'Central Park Mall', type: 'Cooling', status: 'Available', temperature: '5°C', humidity: '90%', bookingId: '', customer: '', startedAt: makeTime(0, 0), endsAt: makeTime(0, 0), delivery: false },
];

export const PREVIEW_BOOKINGS: BookingPreview[] = [
  { id: '#B23892', lockerId: 'CP-006', customer: 'Kevin Tan', startsAt: makeTime(0, 14), endsAt: makeTime(0, 16), duration: '2 hours', type: 'Cooling', delivery: true, status: 'Booked', revenue: 15000 },
  { id: '#B23891', lockerId: 'CP-001', customer: 'Andi Wijaya', startsAt: makeTime(0, 10), endsAt: makeTime(0, 12), duration: '2 hours', type: 'Cooling', delivery: true, status: 'In use', revenue: 15000 },
  { id: '#B23890', lockerId: 'CP-005', customer: 'Siti Rahma', startsAt: makeTime(0, 9), endsAt: makeTime(0, 13), duration: '4 hours', type: 'Normal', delivery: false, status: 'Delivered', revenue: 20000 },
  { id: '#B23889', lockerId: 'CP-003', customer: 'Nadia Putri', startsAt: makeTime(1, 16), endsAt: makeTime(1, 18), duration: '2 hours', type: 'Cooling', delivery: true, status: 'Completed', revenue: 15000 },
  { id: '#B23888', lockerId: 'CP-007', customer: 'Budi Santoso', startsAt: makeTime(1, 12), endsAt: makeTime(1, 14), duration: '2 hours', type: 'Normal', delivery: false, status: 'Completed', revenue: 10000 },
  { id: '#B23887', lockerId: 'CP-005', customer: 'Siti Rahma', startsAt: makeTime(2, 8), endsAt: makeTime(2, 12), duration: '4 hours', type: 'Cooling', delivery: true, status: 'Completed', revenue: 25000 },
  { id: '#B23886', lockerId: 'CP-002', customer: 'Andi Wijaya', startsAt: makeTime(3, 15), endsAt: makeTime(3, 17), duration: '2 hours', type: 'Normal', delivery: false, status: 'Completed', revenue: 10000 },
  { id: '#B23885', lockerId: 'CP-008', customer: 'Nadia Putri', startsAt: makeTime(4, 10), endsAt: makeTime(4, 13), duration: '3 hours', type: 'Cooling', delivery: true, status: 'Completed', revenue: 20000 },
];

export const PREVIEW_ACTIVITY = [
  { icon: 'box', title: 'Locker CP-002', description: 'Booking #B23892 started', time: '10:24 AM', tone: 'green' },
  { icon: 'tools', title: 'Locker CP-004', description: 'Marked as maintenance', time: '09:15 AM', tone: 'orange' },
  { icon: 'box', title: 'Locker CP-001', description: 'Booking #B23891 started', time: '08:40 AM', tone: 'blue' },
  { icon: 'check', title: 'Payment received', description: 'Rp 15,000', time: '07:12 AM', tone: 'green' },
];
