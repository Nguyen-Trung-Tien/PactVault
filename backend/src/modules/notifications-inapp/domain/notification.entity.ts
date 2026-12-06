export type NotificationType =
  | 'PACT_ACTIVATED'
  | 'CHECKIN_SUBMITTED'
  | 'DISPUTE_OPENED'
  | 'DISPUTE_REBUTTAL'
  | 'DISPUTE_RESOLVED'
  | 'PACT_SETTLED'
  | 'PACT_CANCELLED';

export interface NotificationRecord {
  id: string;
  userId: string;
  type: string;
  payload: Record<string, unknown>;
  isRead: boolean;
  readAt: Date | null;
  createdAt: Date;
}

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  payload: Record<string, unknown>;
}
