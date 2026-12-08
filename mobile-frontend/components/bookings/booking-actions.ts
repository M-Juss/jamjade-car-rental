import {
  Car,
  ClipboardList,
  CreditCard,
  Navigation,
  RefreshCcw,
  Star,
  type LucideIcon,
} from 'lucide-react-native';

import type { BookingStatus } from '@/types/booking';

import type { ActionButtonVariant } from './ActionButton';

export type BookingActionKey =
  | 'view_details'
  | 'payment_info'
  | 'pay_balance'
  | 'open_telematics'
  | 'book_again'
  | 'feedback'
  | 'book_another_vehicle';

export type BookingAction = {
  key: BookingActionKey;
  label: string;
  icon: LucideIcon;
  variant: ActionButtonVariant;
};

const detailAction: BookingAction = {
  key: 'view_details',
  label: 'View Details',
  icon: ClipboardList,
  variant: 'primary',
};

const balanceAction: BookingAction = { key: 'pay_balance', label: 'Review & Pay Balance', icon: CreditCard, variant: 'soft' };

const actionsByStatus = {
  Pending: [detailAction],
  Confirmed: [
    detailAction,
    {
      key: 'open_telematics',
      label: 'View Telematics',
      icon: Navigation,
      variant: 'soft',
    },
    {
      key: 'payment_info',
      label: 'Payment Info',
      icon: CreditCard,
      variant: 'soft',
    },
  ],
  Active: [
    detailAction,
    {
      key: 'open_telematics',
      label: 'Open Telematics',
      icon: Navigation,
      variant: 'primary',
    },
  ],
  Ongoing: [
    detailAction,
    {
      key: 'open_telematics',
      label: 'Open Telematics',
      icon: Navigation,
      variant: 'primary',
    },
  ],
  Returned: [detailAction, balanceAction],
  Completed: [
    detailAction,
    { key: 'feedback', label: 'Leave feedback', icon: Star, variant: 'warning' },
    {
      key: 'book_again',
      label: 'Book Again',
      icon: RefreshCcw,
      variant: 'soft',
    },
  ],
  Rejected: [
    detailAction,
    {
      key: 'book_another_vehicle',
      label: 'Book Another Vehicle',
      icon: Car,
      variant: 'soft',
    },
  ],
  'No-show': [detailAction],
  Cancelled: [
    detailAction,
    {
      key: 'book_another_vehicle',
      label: 'Book Another Vehicle',
      icon: Car,
      variant: 'soft',
    },
  ],
} satisfies Record<BookingStatus, BookingAction[]>;

export function getBookingActions(status: BookingStatus, options?: { includeDetails?: boolean; isSelfDrive?: boolean; canLeaveFeedback?: boolean; hasFeedback?: boolean; canPayBalance?: boolean }) {
  const includeDetails = options?.includeDetails ?? true;
  const isSelfDrive = options?.isSelfDrive ?? false;
  const actions: BookingAction[] = actionsByStatus[status].filter(action => action.key !== 'feedback' || options?.canLeaveFeedback || options?.hasFeedback).map(action => action.key === 'feedback' && options?.hasFeedback ? { ...action, label: 'View feedback' } : action).filter(
    (action) => isSelfDrive || action.key !== 'open_telematics',
  );

  if (options?.canPayBalance && ['Pending', 'Confirmed', 'Active', 'Ongoing', 'Returned'].includes(status) && !actions.some(action => action.key === 'pay_balance')) actions.push(balanceAction);

  if (includeDetails) {
    return actions;
  }

  return actions.filter((action) => action.key !== 'view_details');
}
