export function stampMineiroInbox<T>(state: T, count: number, revision: number): T;
export function mineiroInboxPage(state: unknown, cursor: string, limit?: number): {
  next_cursor: string;
  has_more: boolean;
  messages: Array<{ message_id: string; received_at: string | null; type: string; text: string }>;
};
