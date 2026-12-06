// "Start from your goal": common needs, each pointing to the patterns that fit it, with the one thing that tells
// them apart. Shown above the explorer on the tool page (src/components/PatternExplorer.astro). Every pattern appears
// at least once. Wording is neutral: these are starting points, not rankings.
export type Goal = { need: string; picks: { id: string; when: string }[] };

export const GOALS: Goal[] = [
  { need: 'Run steps in a set order', picks: [{ id: 'sequential', when: 'order known in advance' }, { id: 'planner', when: 'order planned at run time' }] },
  { need: 'Get several views at once', picks: [{ id: 'concurrent', when: 'merge every result' }, { id: 'consensus', when: 'vote on one answer' }] },
  { need: 'Send work to the right specialist', picks: [{ id: 'router', when: 'decide once' }, { id: 'handoff', when: 'owner can change' }] },
  { need: 'Split a big job across agents', picks: [{ id: 'supervisor', when: 'one manager' }, { id: 'hierarchical', when: 'teams of teams' }, { id: 'swarm', when: 'peers, no manager' }] },
  { need: 'Reach a quality bar', picks: [{ id: 'evaluator', when: 'separate reviewer' }, { id: 'reflection', when: 'agent reviews itself' }] },
  { need: 'Approve before acting', picks: [{ id: 'human', when: 'a person decides' }, { id: 'makerchecker', when: 'independent checker' }] },
  { need: 'Tackle an open-ended goal', picks: [{ id: 'magentic', when: 'plan, track, re-plan' }, { id: 'react', when: 'think, act, observe' }] },
  { need: 'Discuss or debate', picks: [{ id: 'groupchat', when: 'collaborate in one thread' }, { id: 'debate', when: 'two sides and a judge' }] },
  { need: 'Start with one agent', picks: [{ id: 'single', when: 'one agent, several tools' }] },
  { need: 'Run it in production', picks: [{ id: 'event', when: 'react to business events' }, { id: 'hybrid', when: 'combine checks and approval' }] },
];
