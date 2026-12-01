import type { Booking } from '@/types/booking';

export type DriverServiceTab = 'Upcoming' | 'Active' | 'History';

export function driverServiceTab(booking: Pick<Booking, 'status' | 'driverWorkflow'>): DriverServiceTab {
  if (['Returned', 'Completed', 'Cancelled', 'Rejected', 'No-show'].includes(booking.status)) return 'History';
  if (['Active', 'Ongoing'].includes(booking.status)
    || (booking.status === 'Confirmed' && ['on_way', 'arrived'].includes(booking.driverWorkflow?.status ?? ''))) return 'Active';
  return 'Upcoming';
}
