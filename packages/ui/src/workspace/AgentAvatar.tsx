import type { HarnessId } from '@nexus/protocol';
import { PERSONAS } from '../model/types';
import { HARNESS_LOGOS } from './harnessLogos';

const SIZES = { xs: 'size-4 text-[9px]', sm: 'size-6 text-[11px]', md: 'size-8 text-[13px]' };

export function AgentAvatar({
  agent,
  size = 'md',
}: {
  agent: HarnessId;
  size?: keyof typeof SIZES;
}) {
  const persona = PERSONAS[agent];
  const logo = HARNESS_LOGOS[agent];
  return (
    <span
      aria-hidden
      className={`${SIZES[size]} ${persona.tone} inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-on-accent`}
    >
      {logo ? (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-[58%] w-[58%]">
          <path d={logo} />
        </svg>
      ) : (
        persona.monogram
      )}
    </span>
  );
}
