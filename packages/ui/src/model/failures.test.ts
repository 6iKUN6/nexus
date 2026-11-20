import { describe, expect, it } from 'vitest';
import { failureKind } from './failures';

describe('failureKind', () => {
  it('classifies core storage failures by code', () => {
    expect(failureKind('storage_error', '本地数据库写入失败：disk I/O error')).toBe('storage');
  });

  it('classifies context overflow reported by different harnesses', () => {
    expect(
      failureKind(
        'turn_failed',
        'context_length_exceeded: maximum context length is 272000 tokens',
      ),
    ).toBe('context');
    expect(
      failureKind('process_error', 'API Error: prompt is too long: 250000 tokens > 200000 maximum'),
    ).toBe('context');
    expect(failureKind('model_error', '上下文长度超过模型上限')).toBe('context');
    expect(failureKind('context_exceeded', '')).toBe('context');
  });

  it('leaves unrelated failures alone', () => {
    expect(failureKind('no_terminal_event', 'Codex 结束了运行但没有返回结果。')).toBe('other');
    expect(failureKind('rate_limit', '429 Too Many Requests')).toBe('other');
    expect(failureKind('interrupted', '')).toBe('other');
  });
});
