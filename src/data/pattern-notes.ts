// One short line under the name of each box in the workflow diagrams (src/lib/pattern-diagrams.ts): what that stage
// does. Keyed by pattern id, then by diagram node id. Decision diamonds carry their question already and get no note.
// Keep notes short (about 20 characters); longer ones wrap onto a second line.
export const NODE_NOTES: Record<string, Record<string, string>> = {
  sequential: { in: 'Raw records', b: 'Pulls the batch', n: 'Validates and cleans', p: 'Formats and publishes', out: 'Published data' },
  concurrent: { in: 'Same input to all', b: 'Scores accuracy', n: 'Finds outliers', p: 'Spots trends', agg: 'Merges all results', out: 'One report' },
  groupchat: { in: 'User request', chat: 'Thread everyone reads', b: 'Challenges the draft', n: 'Picks next speaker', p: 'Adds missing detail', out: 'Agreed answer' },
  handoff: { in: 'User request', b: 'Picks the owner', n: 'Owns data issues', p: 'Owns reporting', out: 'Owner responds' },
  magentic: { obj: 'Open-ended goal', mgr: 'Plans and delegates', led: 'Plan and progress', b: 'Gathers data', p: 'Builds the report', out: 'Goal achieved' },
  single: { in: 'User request', ag: 'Reasons, calls tools', t1: 'Public information', t2: 'Internal documents', t3: 'Customer records', out: 'One answer' },
  supervisor: { in: 'User request', sup: 'Splits and combines', w1: 'Does the research', w2: 'Writes the draft', out: 'Final answer' },
  hierarchical: { in: 'Overall goal', root: 'Splits by team', out: 'Assembled result', l1: 'Runs the data team', l2: 'Runs reporting', w1: 'Loads data', w2: 'Checks quality', w3: 'Builds charts', w4: 'Writes summary' },
  router: { in: 'User request', b: 'Billing questions', n: 'Technical issues', p: 'Sales enquiries', out: 'Specialist answer' },
  swarm: { in: 'Task enters', b: 'Starts, checks facts', n: 'Analyses, delegates', p: 'Writes, can finish', out: 'Finished task' },
  planner: { in: 'User goal', pl: 'Writes the steps', plan: 'Ordered steps', ex: 'Runs each step', out: 'Completed plan' },
  evaluator: { in: 'The brief', gen: 'Drafts and revises', ev: 'Scores vs criteria', out: 'Passing version' },
  makerchecker: { in: 'Payment', mk: 'Prepares and submits', ck: 'Checks the rules', out: 'Approved', end: 'Rejected (illustrative)' },
  reflection: { in: 'User request', gen: 'First draft', rev: 'Critiques own work', ref: 'Improves the draft', out: 'Refined answer' },
  react: { in: 'Question', rs: 'Decides next step', act: 'Calls the tool', tool: 'Live metrics', obs: 'Reads the result', out: 'Answer' },
  consensus: { in: 'One question', b: 'Recommends A', n: 'Recommends B', p: 'Recommends A', vote: 'Majority wins', out: 'Option A' },
  debate: { in: 'Build or buy?', b: 'Case for building', p: 'Case for buying', jd: 'Weighs both sides', out: 'Ruling and reasons' },
  event: { ev1: 'Business event', ev2: 'Timer event', bus: 'Delivers to subscribers', b: 'Processes the order', n: 'Builds the report', p: 'Notifies customer', out: 'Independent results' },
  human: { in: 'User request', ag: 'Proposes the action', hr: 'Approve, revise or reject', ex: 'Runs after approval', out: 'Action done', end: 'Rejected, stopped' },
  hybrid: { in: 'User request', sup: 'Delegates work', b: 'Researches', p: 'Analyses', agg: 'Merges results', ev: 'Checks quality', hr: 'Final sign-off', out: 'Approved result' },
};
