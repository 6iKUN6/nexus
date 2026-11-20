import type { Conversation } from '@nexus/protocol';

/**
 * OS notifications for conversations the user is not looking at (ADR 0021).
 * The decision rule lives outside the component tree so it is testable
 * without a DOM: given two conversation snapshots, which transitions deserve
 * a system notification?
 */

export type ConversationNotice = {
  conversation: Conversation;
  /** waiting = a permission prompt or task is blocked on the user. */
  kind: 'waiting' | 'completed' | 'failed';
};

type ViewingContext = {
  /** The conversation currently on screen, if any. */
  activeId: string | null;
  /** Whether the app window has keyboard focus (`document.hasFocus()`). */
  focused: boolean;
};

function noticeKind(state: Conversation['state']): ConversationNotice['kind'] | null {
  switch (state) {
    case 'waiting_user':
      return 'waiting';
    case 'completed':
      return 'completed';
    case 'failed':
      return 'failed';
    default:
      return null;
  }
}

export function conversationNotices(
  previous: readonly Conversation[],
  next: readonly Conversation[],
  context: ViewingContext,
): ConversationNotice[] {
  const before = new Map(previous.map((conversation) => [conversation.id, conversation.state]));
  const notices: ConversationNotice[] = [];
  for (const conversation of next) {
    const previousState = before.get(conversation.id);
    // First sight is not a transition: during start-up every conversation
    // would otherwise re-announce a state that may be hours old.
    if (previousState === undefined || previousState === conversation.state) continue;
    // The user is already looking at this conversation; the card on screen
    // is the notification.
    if (context.focused && conversation.id === context.activeId) continue;
    const kind = noticeKind(conversation.state);
    if (kind) notices.push({ conversation, kind });
  }
  return notices;
}
