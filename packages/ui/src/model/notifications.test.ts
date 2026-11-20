import type { Conversation } from '@nexus/protocol';
import { describe, expect, it } from 'vitest';
import { conversationNotices } from './notifications';

const conversation = (overrides: Partial<Conversation>): Conversation => ({
  id: 'c1',
  title: '整理 notes',
  harnessId: 'fake',
  cwd: '/tmp/project',
  isolation: 'worktree',
  baseCwd: '/tmp/project',
  externalSessionId: null,
  ownerVersion: 1,
  state: 'idle',
  lastSeq: 0,
  preview: '',
  goal: null,
  fallbackHarnessId: null,
  enabledMcpIds: [],
  createdAt: 1,
  updatedAt: 1,
  ...overrides,
});

const background = { activeId: 'other', focused: false };

describe('conversationNotices', () => {
  it('does not announce conversations seen for the first time', () => {
    expect(conversationNotices([], [conversation({ state: 'waiting_user' })], background)).toEqual(
      [],
    );
  });

  it('announces a background run that starts waiting for the user', () => {
    const notices = conversationNotices(
      [conversation({ state: 'running' })],
      [conversation({ state: 'waiting_user' })],
      background,
    );
    expect(notices.map((n) => n.kind)).toEqual(['waiting']);
    expect(notices[0]?.conversation.id).toBe('c1');
  });

  it('announces completion and failure of a background run', () => {
    const completed = conversationNotices(
      [conversation({ state: 'running' })],
      [conversation({ state: 'completed' })],
      background,
    );
    const failed = conversationNotices(
      [conversation({ state: 'running' })],
      [conversation({ state: 'failed' })],
      background,
    );
    expect(completed.map((n) => n.kind)).toEqual(['completed']);
    expect(failed.map((n) => n.kind)).toEqual(['failed']);
  });

  it('ignores transitions to working states', () => {
    expect(
      conversationNotices(
        [conversation({ state: 'idle' })],
        [conversation({ state: 'running' })],
        background,
      ),
    ).toEqual([]);
  });

  it('ignores snapshots where the state did not change', () => {
    expect(
      conversationNotices(
        [conversation({ state: 'waiting_user' })],
        [conversation({ state: 'waiting_user', preview: '新预览' })],
        background,
      ),
    ).toEqual([]);
  });

  it('stays silent for the conversation on screen while the window is focused', () => {
    expect(
      conversationNotices(
        [conversation({ state: 'running' })],
        [conversation({ state: 'waiting_user' })],
        { activeId: 'c1', focused: true },
      ),
    ).toEqual([]);
  });

  it('still announces the active conversation while the window is unfocused', () => {
    const notices = conversationNotices(
      [conversation({ state: 'running' })],
      [conversation({ state: 'completed' })],
      { activeId: 'c1', focused: false },
    );
    expect(notices.map((n) => n.kind)).toEqual(['completed']);
  });

  it('announces a background conversation even while the window is focused', () => {
    const notices = conversationNotices(
      [conversation({ state: 'running' })],
      [conversation({ state: 'waiting_user' })],
      { activeId: 'other', focused: true },
    );
    expect(notices.map((n) => n.kind)).toEqual(['waiting']);
  });

  it('reports every transitioning conversation in one snapshot', () => {
    const notices = conversationNotices(
      [conversation({ id: 'a', state: 'running' }), conversation({ id: 'b', state: 'running' })],
      [
        conversation({ id: 'a', state: 'waiting_user' }),
        conversation({ id: 'b', state: 'failed' }),
        conversation({ id: 'c', state: 'completed' }),
      ],
      background,
    );
    expect(notices.map((n) => [n.conversation.id, n.kind])).toEqual([
      ['a', 'waiting'],
      ['b', 'failed'],
    ]);
  });
});
