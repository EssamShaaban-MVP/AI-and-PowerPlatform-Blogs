// Technical specifications for the 20 patterns in the Agentic AI Pattern Explorer (src/components/AboutRobot.astro).
// Keyed by the explorer's pattern ids; the UI renders them in a collapsible details panel, so nothing is hard-coded
// in components. Every documentation link below was checked against Microsoft Learn (or the original paper on
// arXiv, labelled "research"). Support levels describe the platform as documented — only patterns 1–5 are
// built-in Microsoft Agent Framework orchestrations.
//
// Support levels
//   native          – a built-in orchestration of that technology
//   feature         – a documented platform capability that implements the pattern directly
//   building-blocks – assembled from documented primitives (edges, sub-workflows, agents-as-tools, evaluators…)
//   custom          – needs your own orchestration code or services

export type Support = 'native' | 'feature' | 'building-blocks' | 'custom';
export const SUPPORT_LABEL: Record<Support, string> = {
  native: 'Native orchestration',
  feature: 'Platform feature',
  'building-blocks': 'Build from primitives',
  custom: 'Custom implementation',
};
export type Level = 'Low' | 'Medium' | 'High';
/** How much a person has to be involved while the pattern runs (not whether oversight is wise: it usually is). */
export type HumanLevel = 'Optional' | 'Recommended' | 'Required';
export interface DocLink { label: string; url: string; kind?: 'research' }
/** Availability or lifecycle status, recorded only as stated in the linked Microsoft documentation. */
export type Availability = { tech: string; status: 'Generally available' | 'Released' | 'Prerelease' | 'Preview' | 'Early release' | 'Deprecated' | 'Retired'; note: string; source: DocLink };
/** Freshness metadata. `reviewed` is set by hand when the content is actually reviewed; it is never computed at build time. */
export interface Freshness { reviewed: string; checkedAgainst: { name: string; version?: string }[]; availability: Availability[] }
export interface PatternSpec {
  id: string; name: string; category: string;
  support: Support; supportNote: string;
  technical: string;
  execution: string; complexity: Level; coordination: string;
  latency: { level: Level; note: string };
  scalability: string; predictability: { level: Level; note: string };
  human: { level: HumanLevel; note: string };
  whenToUse: string[]; whenToAvoid: string[];
  advantages: string[]; limitations: string[];
  useCases: string[]; security: string[]; failure: string[];
  /** Design decisions to settle before building (limits, state, context, routing, approvals). */ considerations: string[];
  /** Relative operational cost: a qualitative rating from how many model calls a request typically triggers, not a price. */
  cost: { level: Level; note: string };
  /** Content freshness: when the technical content was last reviewed, what it was checked against, and availability notes. */
  freshness: Freshness;
  implementations: { tech: string; support: Support; note: string }[];
  docs: DocLink[];
}

// ---- Official documentation (verified URLs) ----
const L = (label: string, url: string, kind?: 'research'): DocLink => ({ label, url, ...(kind ? { kind } : {}) });
const D = {
  afOrch: L('Agent Framework: workflow orchestrations', 'https://learn.microsoft.com/agent-framework/workflows/orchestrations/'),
  afSeq: L('Agent Framework: sequential orchestration', 'https://learn.microsoft.com/agent-framework/workflows/orchestrations/sequential'),
  afConc: L('Agent Framework: concurrent orchestration', 'https://learn.microsoft.com/agent-framework/workflows/orchestrations/concurrent'),
  afGroup: L('Agent Framework: group chat orchestration', 'https://learn.microsoft.com/agent-framework/workflows/orchestrations/group-chat'),
  afHandoff: L('Agent Framework: handoff orchestration', 'https://learn.microsoft.com/agent-framework/workflows/orchestrations/handoff'),
  afMagentic: L('Agent Framework: Magentic orchestration', 'https://learn.microsoft.com/agent-framework/workflows/orchestrations/magentic'),
  afHitl: L('Agent Framework: human-in-the-loop', 'https://learn.microsoft.com/agent-framework/workflows/human-in-the-loop'),
  afCheckpoints: L('Agent Framework: workflow checkpoints', 'https://learn.microsoft.com/agent-framework/workflows/checkpoints'),
  afEdges: L('Agent Framework: edges (conditional, switch-case, fan-out/in)', 'https://learn.microsoft.com/agent-framework/concepts/workflows/edges'),
  afSub: L('Agent Framework: sub-workflows', 'https://learn.microsoft.com/agent-framework/concepts/workflows/advanced/sub-workflows'),
  afAgentsAsTools: L('Agent Framework: agents as tools', 'https://learn.microsoft.com/agent-framework/journey/agents-as-tools'),
  afTools: L('Agent Framework: tools overview', 'https://learn.microsoft.com/agent-framework/agents/tools/'),
  afToolApproval: L('Agent Framework: tool approval', 'https://learn.microsoft.com/agent-framework/agents/tools/tool-approval'),
  afPlanning: L('Agent Framework: planning and todos', 'https://learn.microsoft.com/agent-framework/agents/planning-and-todos'),
  afLooping: L('Agent Framework: bounded looping', 'https://learn.microsoft.com/agent-framework/agents/looping'),
  afEval: L('Agent Framework: evaluation', 'https://learn.microsoft.com/agent-framework/agents/evaluation'),
  azPatterns: L('Azure Architecture Center: AI agent orchestration patterns', 'https://learn.microsoft.com/azure/architecture/ai-ml/guide/ai-agent-design-patterns'),
  azMakerChecker: L('Azure Architecture Center: maker-checker loops (group chat)', 'https://learn.microsoft.com/azure/architecture/ai-ml/guide/ai-agent-design-patterns#maker-checker-loops'),
  azImpl: L('Azure Architecture Center: implementation considerations', 'https://learn.microsoft.com/azure/architecture/ai-ml/guide/ai-agent-design-patterns#implementation-considerations'),
  azAppDesign: L('Well-Architected: orchestration vs. agent collaboration', 'https://learn.microsoft.com/azure/well-architected/ai/application-design'),
  azAgentsScale: L('Azure Architecture Center: dynamic AI agents at scale', 'https://learn.microsoft.com/azure/architecture/solution-ideas/articles/ai-agents-at-scale'),
  azEvent: L('Azure Architecture Center: event-driven architecture style', 'https://learn.microsoft.com/azure/architecture/guide/architecture-styles/event-driven'),
  eventGrid: L('Azure Event Grid overview', 'https://learn.microsoft.com/azure/event-grid/overview'),
  foundryAgents: L('Microsoft Foundry Agent Service overview', 'https://learn.microsoft.com/azure/foundry/agents/overview'),
  foundryWorkflows: L('Microsoft Foundry: workflows (retired December 1, 2026; migration guide)', 'https://learn.microsoft.com/azure/foundry/agents/concepts/workflow'),
  foundryEvals: L('Microsoft Foundry: agent evaluators', 'https://learn.microsoft.com/azure/foundry/concepts/evaluation-evaluators/agent-evaluators'),
  csGenOrch: L('Copilot Studio: generative orchestration', 'https://learn.microsoft.com/microsoft-copilot-studio/advanced-generative-actions'),
  csMulti: L('Copilot Studio: multi-agent orchestration patterns', 'https://learn.microsoft.com/microsoft-copilot-studio/guidance/multi-agent-patterns'),
  csOtherAgents: L('Copilot Studio: add other agents (child and connected)', 'https://learn.microsoft.com/microsoft-copilot-studio/authoring-add-other-agents'),
  csTaskAgents: L('Copilot Studio: task agents (Microsoft Copilot harness)', 'https://learn.microsoft.com/microsoft-copilot-studio/agents-experience/task-agents-overview'),
  csGenFaq: L('Copilot Studio: generative orchestration FAQ (safeguards)', 'https://learn.microsoft.com/microsoft-copilot-studio/faqs-generative-orchestration'),
  csFlowApprovals: L('Copilot Studio: multistage and AI approvals in agent flows', 'https://learn.microsoft.com/microsoft-copilot-studio/flows-advanced-approvals'),
  csTriggers: L('Copilot Studio: event triggers', 'https://learn.microsoft.com/microsoft-copilot-studio/authoring-triggers-about'),
  orchSub: L('Microsoft agents architecture: orchestrator and subagent patterns', 'https://learn.microsoft.com/agents/architecture/multi-agent-orchestrator-sub-agent'),
  promptShields: L('Azure AI Content Safety: Prompt Shields', 'https://learn.microsoft.com/azure/ai-services/content-safety/concepts/jailbreak-detection'),
  xpia: L('Defend against indirect prompt injection', 'https://learn.microsoft.com/security/zero-trust/sfi/defend-indirect-prompt-injection'),
  afFunctionTools: L('Agent Framework: function tools', 'https://learn.microsoft.com/agent-framework/agents/tools/function-tools'),
  afHumanLoop: L('Agent Framework: human-in-the-loop (requests and responses)', 'https://learn.microsoft.com/agent-framework/workflows/human-in-the-loop'),
  afPyChanges: L('Agent Framework: Python 2026 significant changes (release notes)', 'https://learn.microsoft.com/agent-framework/support/upgrade/python-2026-significant-changes'),
  afHosting: L('Agent Framework: Foundry hosted agents integration', 'https://learn.microsoft.com/agent-framework/hosting/foundry-hosted-agent'),
  foundryClassicConnected: L('Microsoft Foundry (classic): connected agents (deprecated)', 'https://learn.microsoft.com/azure/foundry-classic/agents/how-to/connected-agents'),
  laBranches: L('Azure Logic Apps: create parallel branches', 'https://learn.microsoft.com/azure/logic-apps/logic-apps-control-flow-branches'),
  laSwitch: L('Azure Logic Apps: switch actions', 'https://learn.microsoft.com/azure/logic-apps/logic-apps-control-flow-switch-statement'),
  laAgentWorkflows: L('Azure Logic Apps: agentic workflows', 'https://learn.microsoft.com/azure/logic-apps/agent-workflows-concepts'),
  laFoundry: L('Azure Logic Apps: automate Microsoft Foundry agents with workflows (preview)', 'https://learn.microsoft.com/azure/logic-apps/automate-foundry-agents-with-workflows'),
  hostedAgents: L('Microsoft Foundry: hosted agents', 'https://learn.microsoft.com/azure/foundry/agents/concepts/hosted-agents'),
  foundryRbac: L('Microsoft Foundry: role-based access control', 'https://learn.microsoft.com/azure/foundry/concepts/rbac-foundry'),
  foundryFunctions: L('Microsoft Foundry: function calling', 'https://learn.microsoft.com/azure/foundry/agents/how-to/tools/function-calling'),
  durableAgents: L('Durable agents with Microsoft Agent Framework (Azure Functions)', 'https://learn.microsoft.com/azure/durable-task/sdks/durable-agents-microsoft-agent-framework'),
  csHitlWorkflows: L('Copilot Studio: human-in-the-loop gates in workflows', 'https://learn.microsoft.com/microsoft-copilot-studio/guidance/workflows-human-in-the-loop'),
  react: L('ReAct: Synergizing Reasoning and Acting in Language Models', 'https://arxiv.org/abs/2210.03629', 'research'),
  selfRefine: L('Self-Refine: Iterative Refinement with Self-Feedback', 'https://arxiv.org/abs/2303.17651', 'research'),
  reflexion: L('Reflexion: Language Agents with Verbal Reinforcement Learning', 'https://arxiv.org/abs/2303.11366', 'research'),
  debate: L('Improving Factuality and Reasoning in Language Models through Multiagent Debate', 'https://arxiv.org/abs/2305.14325', 'research'),
};

/** Verified documentation links, shared with src/data/pattern-implementations.ts. */
export const DOCS = D;

const AF = 'Microsoft Agent Framework', FD = 'Microsoft Foundry', CS = 'Copilot Studio';
const MAF = 'Microsoft Agent Framework orchestration';

const SPECS: Omit<PatternSpec, 'considerations' | 'cost' | 'freshness'>[] = [
  {
    id: 'sequential', name: 'Sequential orchestration', category: MAF,
    support: 'native', supportNote: 'Built-in Agent Framework orchestration.',
    technical: 'A linear pipeline: each agent receives the previous agent’s output (by default its full conversation) and passes its result to the next agent in a fixed order.',
    execution: 'Synchronous, ordered pipeline', complexity: 'Low', coordination: 'Predefined order; no runtime routing decisions',
    latency: { level: 'Medium', note: 'Sum of every stage; no parallelism' },
    scalability: 'Scales per request; throughput limited by the slowest stage. Long pipelines grow the context passed forward.',
    predictability: { level: 'High', note: 'Deterministic order; only stage outputs vary' },
    human: { level: 'Optional', note: 'Not needed to run. Approval checkpoints can sit between stages when a stage’s output is consequential.' },
    whenToUse: ['Each step depends on the previous step’s output', 'Draft → review → polish style refinement', 'Processes with clear, stable stages'],
    whenToAvoid: ['Stages are independent and could run in parallel', 'The next step depends on runtime judgement', 'Early-stage errors must not cascade'],
    advantages: ['Simple to reason about, test and audit', 'Clear separation of responsibilities', 'Easy to insert approvals between stages'],
    limitations: ['Early failures propagate downstream', 'No parallelism, so latency adds up', 'Context grows at each hop'],
    useCases: ['Document drafting, review and formatting', 'Data extraction → validation → enrichment', 'Multi-stage contract or policy review'],
    security: ['Validate each stage’s output before the next consumes it', 'Give each agent only the tools its stage needs', 'Log stage inputs/outputs for audit'],
    failure: ['Checkpoint between stages to resume without replaying earlier work', 'Retry the failed stage with bounded attempts', 'Stop the pipeline on validation failure rather than passing bad data on'],
    implementations: [
      { tech: AF, support: 'native', note: 'Sequential orchestration (built-in); tool approval for HITL' },
      { tech: FD, support: 'building-blocks', note: 'Agent Framework orchestration run as a Foundry hosted agent, or a visual, low-code orchestration that calls Foundry agents from Azure Logic Apps (preview). Foundry’s visual workflows retired Dec 1, 2026' },
      { tech: CS, support: 'building-blocks', note: 'Generative orchestration calls selected agents/tools in sequence' },
    ],
    docs: [D.afSeq, D.azPatterns, D.afCheckpoints],
  },
  {
    id: 'concurrent', name: 'Concurrent (parallel) orchestration', category: MAF,
    support: 'native', supportNote: 'Built-in Agent Framework orchestration.',
    technical: 'Fan-out/fan-in: the same input is sent to several agents that work independently in parallel; an aggregator combines their results.',
    execution: 'Parallel fan-out with fan-in aggregation', complexity: 'Medium', coordination: 'Broadcast input; aggregation step merges results',
    latency: { level: 'Low', note: 'Bounded by the slowest agent, not the sum' },
    scalability: 'Horizontal: add agents for more perspectives; watch model quota, rate limits and cost per request.',
    predictability: { level: 'Medium', note: 'Fixed participants; merged result depends on aggregation logic' },
    human: { level: 'Optional', note: 'Not needed to run. People usually review the aggregated result rather than each branch.' },
    whenToUse: ['Independent analyses of the same input', 'Multiple perspectives (risk, legal, technical)', 'Latency-sensitive work that parallelizes'],
    whenToAvoid: ['Agents need each other’s intermediate results', 'Results conflict and there is no clear merge rule', 'Strict resource or rate-limit constraints'],
    advantages: ['Lower end-to-end latency', 'Diverse, independent viewpoints', 'Agents stay simple and isolated'],
    limitations: ['Requires conflict resolution when results disagree', 'Higher token and compute cost per request', 'Shared mutable state across agents is unsafe'],
    useCases: ['Investment analysis from financial, ESG and market agents', 'Parallel document checks (PII, compliance, quality)', 'Multi-source research summaries'],
    security: ['Do not share mutable state between parallel agents', 'Apply consistent content filtering to every branch', 'Aggregate only validated outputs'],
    failure: ['Define partial-result policy when one branch fails or times out', 'Per-branch timeouts and retries', 'Aggregator handles missing or contradictory inputs explicitly'],
    implementations: [
      { tech: AF, support: 'native', note: 'Concurrent orchestration (built-in); fan-out/fan-in edges for custom graphs' },
      { tech: FD, support: 'building-blocks', note: 'Agent Framework orchestration run as a Foundry hosted agent, or a visual, low-code orchestration that calls Foundry agents from Azure Logic Apps (preview). Foundry’s visual workflows retired Dec 1, 2026' },
      { tech: CS, support: 'custom', note: 'No concurrent orchestration primitive; task agents can run independent assignments in parallel, but only in the Microsoft Copilot harness and early-release environments' },
    ],
    docs: [D.afConc, D.afEdges, D.azPatterns, D.csTaskAgents],
  },
  {
    id: 'groupchat', name: 'Group chat orchestration', category: MAF,
    support: 'native', supportNote: 'Built-in Agent Framework orchestration.',
    technical: 'Agents contribute to one shared conversation in a star topology; a manager selects the next speaker (round-robin, prompt-based or custom) and decides when the discussion ends.',
    execution: 'Turn-based conversation', complexity: 'Medium', coordination: 'Central chat manager selects speakers',
    latency: { level: 'High', note: 'Multiple rounds of turns before a result' },
    scalability: 'Context grows every turn; Microsoft guidance suggests limiting to about three agents for control.',
    predictability: { level: 'Medium', note: 'Speaker order is managed; content and round count vary' },
    human: { level: 'Optional', note: 'A person can take part in the conversation as a participant, or review the final response.' },
    whenToUse: ['Iterative refinement and review', 'Brainstorming with complementary expertise', 'Quality gates with a transparent shared transcript'],
    whenToAvoid: ['A linear pipeline or simple delegation is enough', 'Real-time latency requirements', 'No objective way to decide the task is complete'],
    advantages: ['Single transcript gives transparency and auditability', 'Flexible speaker selection strategies', 'Natural fit for human participants'],
    limitations: ['Risk of conversation loops', 'Hard to control with many agents', 'Token usage grows with history'],
    useCases: ['Writer–reviewer content workflows', 'Cross-functional design reviews', 'Compliance review with multiple expert perspectives'],
    security: ['Agents are typically read-only; avoid side-effecting tools', 'All participants see the full history — scope sensitive data', 'Human observers can intervene or approve'],
    failure: ['Cap the number of rounds', 'Termination condition owned by the manager', 'Escalate to a human when the cap is reached'],
    implementations: [
      { tech: AF, support: 'native', note: 'Group chat orchestration with custom managers' },
      { tech: FD, support: 'building-blocks', note: 'Agent Framework orchestration run as a Foundry hosted agent, or a visual, low-code orchestration that calls Foundry agents from Azure Logic Apps (preview). Foundry’s visual workflows retired Dec 1, 2026' },
      { tech: CS, support: 'custom', note: 'No shared multi-agent chat primitive' },
    ],
    docs: [D.afGroup, D.azPatterns],
  },
  {
    id: 'handoff', name: 'Handoff orchestration', category: MAF,
    support: 'native', supportNote: 'Built-in Agent Framework orchestration.',
    technical: 'Agents in a mesh transfer control to a better-suited agent by calling injected handoff tools; one agent is active at a time and owns the task after handoff. The conversation goes with it: by default, user and agent messages are synchronized between participants, while tool calls and their results are not.',
    execution: 'Dynamic delegation, one active agent', complexity: 'Medium', coordination: 'Agents decide when and to whom to hand off',
    latency: { level: 'Medium', note: 'Grows with the number of handoffs' },
    scalability: 'Add specialists with handoff rules; routing quality degrades as options multiply.',
    predictability: { level: 'Low', note: 'Routing path emerges at runtime' },
    human: { level: 'Recommended', note: 'Conversations commonly return to the user between turns, and a human agent is a typical escalation target when no specialist fits.' },
    whenToUse: ['The right specialist only becomes clear during the conversation', 'Customer support triage', 'Interactive, multi-turn conversations'],
    whenToAvoid: ['The route is known upfront (use a router)', 'The caller must keep ownership of the task (use agents-as-tools)', 'Strictly bounded latency'],
    advantages: ['The conversation history moves with the task', 'No central orchestrator bottleneck', 'Natural multi-turn user experience'],
    limitations: ['Risk of infinite handoff loops', 'Unpredictable routing paths', 'Agents must support local tool execution'],
    useCases: ['Customer service triage to billing, tech or sales', 'IT help desk escalation', 'Insurance claims intake'],
    security: ['Restrict which agents each agent may hand off to', 'Gate sensitive tools with approval (e.g. refunds)', 'Re-check authorization at the receiving agent'],
    failure: ['Limit handoff depth/count', 'Route to a human or fallback agent when no specialist fits', 'Log every transfer for traceability'],
    implementations: [
      { tech: AF, support: 'native', note: 'Handoff orchestration (mesh); tool approval supported' },
      { tech: CS, support: 'custom', note: 'Connected agents return control to the caller (agent-as-tool), not a full handoff' },
      { tech: FD, support: 'building-blocks', note: 'Agent Framework orchestration run as a Foundry hosted agent, or a visual, low-code orchestration that calls Foundry agents from Azure Logic Apps (preview). Foundry’s visual workflows retired Dec 1, 2026' },
    ],
    docs: [D.afHandoff, D.afToolApproval, D.azPatterns],
  },
  {
    id: 'magentic', name: 'Magentic orchestration', category: MAF,
    support: 'native', supportNote: 'Built-in Agent Framework orchestration (based on Magentic-One). In .NET the Magentic types are marked experimental (MAAIW001).',
    technical: 'A manager agent records a plan in a task ledger, assigns each step to a specialist agent and updates a progress ledger every round; when progress stalls it re-plans, within round, stall and reset limits.',
    execution: 'Plan–delegate–evaluate loop', complexity: 'High', coordination: 'Manager maintains a task ledger and selects agents dynamically',
    latency: { level: 'High', note: 'Many planning and execution rounds' },
    scalability: 'Handles open-ended problems; cost and runtime grow with re-planning iterations.',
    predictability: { level: 'Low', note: 'Plan and path change at runtime' },
    human: { level: 'Recommended', note: 'Open-ended plans should not run unattended: a person reviews the plan and progress and can stop the run.' },
    whenToUse: ['Open-ended problems with no known solution path', 'Tasks needing research, computation and iteration', 'Incident response with evolving plans'],
    whenToAvoid: ['A fixed workflow solves the problem', 'Time-sensitive tasks', 'Goals too ambiguous to judge progress'],
    advantages: ['Adapts the plan as information arrives', 'Audit trail through the task ledger', 'Supports human plan review'],
    limitations: ['Slow to converge', 'Can stall on ambiguous goals', 'Performance outside the original Magentic-One design is untested'],
    useCases: ['Site reliability incident remediation', 'Complex research and report building', 'Multi-step data investigations'],
    security: ['Review plans before execution for sensitive actions', 'Least-privilege tools for each specialist', 'Persist the ledger for post-run review'],
    failure: ['Stall and loop detection by the manager', 'Iteration and budget caps', 'Escalate to a human when progress stalls'],
    implementations: [
      { tech: AF, support: 'native', note: 'Magentic orchestration with plan review' },
      { tech: CS, support: 'building-blocks', note: 'Orchestrator–subagent pattern with child/connected agents' },
      { tech: FD, support: 'building-blocks', note: 'Agent Framework orchestration run as a Foundry hosted agent, or a visual, low-code orchestration that calls Foundry agents from Azure Logic Apps (preview). Foundry’s visual workflows retired Dec 1, 2026' },
    ],
    docs: [D.afMagentic, D.azPatterns, D.orchSub],
  },

  {
    id: 'single', name: 'Single-agent orchestration', category: 'Agentic architecture',
    support: 'feature', supportNote: 'The basic agent capability of every platform; not a multi-agent orchestration.',
    technical: 'One agent with instructions, knowledge and tools handles the task end-to-end, choosing tools through the model’s tool-calling loop.',
    execution: 'Single agent with a tool-calling loop', complexity: 'Low', coordination: 'None between agents; the model selects tools',
    latency: { level: 'Low', note: 'Fewest hops; grows with tool calls' },
    scalability: 'Simple to scale; tool selection degrades when the agent has too many similar tools.',
    predictability: { level: 'Medium', note: 'Tool choice is model-driven' },
    human: { level: 'Optional', note: 'Approval before consequential tool calls (tool approval); otherwise the agent runs on its own.' },
    whenToUse: ['One domain and a manageable tool set', 'Start here before going multi-agent', 'Assistants and copilots for a single team'],
    whenToAvoid: ['Many overlapping tools confuse selection', 'Different governance or access per capability', 'Independent teams own different parts'],
    advantages: ['Lowest latency and operational cost', 'Easiest to test and govern', 'No inter-agent context handoff'],
    limitations: ['Instruction and tool sprawl over time', 'Single point of failure', 'Harder to reuse parts independently'],
    useCases: ['HR or IT policy Q&A grounded in documents', 'CRM lookup and update assistant', 'Personal productivity copilots'],
    security: ['Validate and authorize model-generated tool calls', 'Least-privilege identities for tools', 'Prompt Shields for direct and indirect prompt injection'],
    failure: ['Bound the number of tool iterations', 'Graceful fallback answer when tools fail', 'Trace tool calls for diagnosis'],
    implementations: [
      { tech: FD, support: 'feature', note: 'Foundry Agent Service agents with tools' },
      { tech: CS, support: 'feature', note: 'Agent with generative orchestration over topics, tools and knowledge' },
      { tech: AF, support: 'feature', note: 'Agents with function, MCP and hosted tools' },
    ],
    docs: [D.foundryAgents, D.csGenOrch, D.afTools, D.azAppDesign],
  },
  {
    id: 'supervisor', name: 'Supervisor orchestration', category: 'Agentic architecture',
    support: 'feature', supportNote: 'Implemented with agents-as-tools or child/connected agents; not a separate built-in orchestration.',
    technical: 'A supervisor keeps ownership of the task, delegates subtasks to worker agents exposed as tools, receives their results and composes the final answer.',
    execution: 'Central delegation; control returns to the supervisor', complexity: 'Medium', coordination: 'Supervisor selects workers by description',
    latency: { level: 'Medium', note: 'Each delegation adds an orchestration hop' },
    scalability: 'Add workers without changing others; supervisor routing degrades with many similar workers.',
    predictability: { level: 'Medium', note: 'Delegation choices are model-driven' },
    human: { level: 'Optional', note: 'The supervisor can escalate a sub-task or the consolidated answer to a person before finishing.' },
    whenToUse: ['Distinct domains with one entry point', 'Reusable specialist agents', 'The supervisor must own the final response'],
    whenToAvoid: ['Fixed order is known (use sequential)', 'Only one knowledge source (use a single agent)', 'Tight latency budgets'],
    advantages: ['Single entry point and one voice to the user', 'Modular, independently owned workers', 'Clear task ownership'],
    limitations: ['Supervisor is a bottleneck and single point of failure', 'Extra hops add latency', 'Duplicate or partial replies if roles are unclear'],
    useCases: ['IT agent calling an HR or Sales agent', 'Contract review with clause and compliance workers', 'Sales copilot with scoring and proposal agents'],
    security: ['Workers may hold privileges the supervisor lacks — gate those calls', 'Correlate parent and worker telemetry', 'Pass only the context each worker needs'],
    failure: ['Supervisor handles worker errors and timeouts', 'Fallback to a reduced answer when a worker fails', 'Retry with bounded attempts'],
    implementations: [
      { tech: AF, support: 'feature', note: 'Agents as tools (inner agent exposed as a function tool)' },
      { tech: CS, support: 'feature', note: 'Child agents and connected agents' },
      { tech: FD, support: 'building-blocks', note: 'Agents as tools with Agent Framework, run as a Foundry hosted agent (classic connected agents are deprecated)' },
    ],
    docs: [D.afAgentsAsTools, D.csMulti, D.csOtherAgents, D.orchSub],
  },
  {
    id: 'hierarchical', name: 'Hierarchical orchestration', category: 'Agentic architecture',
    support: 'building-blocks', supportNote: 'Composed from nested workflows or nested supervisors.',
    technical: 'A tree of supervisors: a root delegates to team leads, which delegate to their own workers; each level aggregates results upward.',
    execution: 'Multi-level delegation', complexity: 'High', coordination: 'Each level coordinates only its direct children',
    latency: { level: 'High', note: 'Every level adds orchestration overhead' },
    scalability: 'Scales organizationally to many agents; each nesting level adds overhead.',
    predictability: { level: 'Medium', note: 'Structure is fixed; delegation within levels varies' },
    human: { level: 'Recommended', note: 'People typically review the root result and decisions that cross team boundaries.' },
    whenToUse: ['Large problems that decompose by domain and sub-domain', 'Separate teams own separate branches', 'Isolation of state per branch'],
    whenToAvoid: ['A flat supervisor is enough', 'Latency-sensitive interactions', 'Small agent counts'],
    advantages: ['Mirrors organizational ownership', 'Isolated, reusable sub-teams', 'Contains blast radius per branch'],
    limitations: ['Highest coordination overhead', 'Harder end-to-end debugging', 'Platform depth limits may apply'],
    useCases: ['Enterprise reporting split into data and reporting teams', 'Large migration or audit programmes', 'Multi-department service desks'],
    security: ['Enforce permissions at every level, not only the root', 'Isolate state between branches', 'Trace across levels with correlation IDs'],
    failure: ['Errors propagate to the parent level', 'Checkpoint parent workflows including nested state', 'Degrade by dropping a failed branch when acceptable'],
    implementations: [
      { tech: AF, support: 'building-blocks', note: 'Sub-workflows nested as executors, with checkpointing' },
      { tech: CS, support: 'building-blocks', note: 'Child/connected agents; check delegation-depth limits for your harness' },
      { tech: FD, support: 'building-blocks', note: 'Agent Framework orchestration run as a Foundry hosted agent, or a visual, low-code orchestration that calls Foundry agents from Azure Logic Apps (preview). Foundry’s visual workflows retired Dec 1, 2026' },
    ],
    docs: [D.afSub, D.afCheckpoints, D.csOtherAgents],
  },
  {
    id: 'router', name: 'Router orchestration', category: 'Agentic architecture',
    support: 'building-blocks', supportNote: 'Deterministic routing via workflow edges, or model-based routing via generative orchestration.',
    technical: 'A classifier (rules or a model) inspects the request once and sends it to exactly one specialist path; the router does no further work.',
    execution: 'Classify once, then dispatch', complexity: 'Low', coordination: 'Router decision with a default route',
    latency: { level: 'Low', note: 'One classification step before the specialist' },
    scalability: 'Add routes easily; large agent pools need semantic pre-selection.',
    predictability: { level: 'High', note: 'Deterministic with rules; model-based routing is less predictable' },
    human: { level: 'Optional', note: 'Low-confidence or unrecognised requests should fall back to a human queue.' },
    whenToUse: ['Clearly separable request categories', 'Cost control by sending simple requests to cheaper paths', 'Front door for several specialists'],
    whenToAvoid: ['Requests span multiple domains at once', 'The right specialist emerges mid-conversation (use handoff)', 'Categories overlap heavily'],
    advantages: ['Simple, cheap and fast', 'Easy to test per route', 'Clear audit of routing decisions'],
    limitations: ['Misclassification sends work to the wrong specialist', 'Single-route only', 'Needs a fallback route'],
    useCases: ['Ticket routing to billing, tech or sales', 'Intent routing in customer chat', 'Model routing by task complexity'],
    security: ['Never route on untrusted fields alone for privileged paths', 'Per-route authorization', 'Log routing decisions'],
    failure: ['Default/fallback route for uncertain cases', 'Route low-confidence requests to a human', 'Monitor misroute rates'],
    implementations: [
      { tech: AF, support: 'building-blocks', note: 'Conditional and switch-case edges with a default case' },
      { tech: CS, support: 'feature', note: 'Generative orchestration selects topics/agents by description' },
      { tech: FD, support: 'building-blocks', note: 'Dynamic agent selection at scale (solution idea)' },
    ],
    docs: [D.afEdges, D.csGenOrch, D.azAgentsScale],
  },
  {
    id: 'swarm', name: 'Swarm orchestration', category: 'Agentic architecture',
    support: 'custom', supportNote: 'No built-in swarm orchestration; the closest primitive is Agent Framework handoff (mesh).',
    technical: 'Peer agents collaborate directly without a central coordinator, exchanging work and context; whichever agent completes the task delivers the result.',
    execution: 'Decentralized peer-to-peer', complexity: 'High', coordination: 'Emergent; agents decide locally',
    latency: { level: 'Medium', note: 'Depends on how many peer exchanges occur' },
    scalability: 'No central bottleneck, but coordination traffic grows quickly with peers.',
    predictability: { level: 'Low', note: 'Behavior emerges from local decisions' },
    human: { level: 'Recommended', note: 'With no central controller, people need observability and a way to stop runaway delegation.' },
    whenToUse: ['Exploratory tasks without a fixed owner', 'Resilience to the loss of any single agent', 'Research prototypes'],
    whenToAvoid: ['Regulated processes needing clear ownership', 'Consistent, repeatable outcomes required', 'Production systems without strong observability'],
    advantages: ['No single point of failure', 'Flexible collaboration', 'Peers can be added independently'],
    limitations: ['Hard to debug and audit', 'Risk of loops and duplicated work', 'Unclear task ownership'],
    useCases: ['Exploratory research and ideation', 'Distributed simulation', 'Peer review among specialist agents'],
    security: ['Restrict which peers can talk to which', 'Strong identity per agent', 'Centralized logging despite decentralized control'],
    failure: ['Global step and time budgets', 'Termination detection', 'Fallback to a coordinator when stuck'],
    implementations: [
      { tech: AF, support: 'building-blocks', note: 'Handoff orchestration (mesh topology) as the nearest primitive' },
      { tech: CS, support: 'custom', note: 'Not supported as a pattern' },
      { tech: FD, support: 'custom', note: 'Custom orchestration' },
    ],
    docs: [D.afHandoff, D.azPatterns],
  },
  {
    id: 'planner', name: 'Planner–executor orchestration', category: 'Agentic architecture',
    support: 'building-blocks', supportNote: 'Supported through planning features and Magentic-style ledgers; a separate planner/executor pair is custom.',
    technical: 'A planner produces an explicit step-by-step plan; an executor runs the steps and may request re-planning when a step fails or new information appears.',
    execution: 'Plan, then execute (with re-plan loop)', complexity: 'Medium', coordination: 'Shared plan artifact',
    latency: { level: 'Medium', note: 'Upfront planning plus execution; re-plans add time' },
    scalability: 'Plans make long tasks tractable; very long plans need checkpointing.',
    predictability: { level: 'Medium', note: 'Explicit plan is reviewable before execution' },
    human: { level: 'Optional', note: 'A person can approve the plan before execution, especially when steps change systems.' },
    whenToUse: ['Multi-step tasks that benefit from an explicit plan', 'Plans must be reviewed or approved', 'Long-running tasks'],
    whenToAvoid: ['Single-step requests', 'Highly dynamic environments where plans go stale instantly', 'Strict latency budgets'],
    advantages: ['Reviewable plan before side effects', 'Separation of reasoning and doing', 'Easier progress tracking'],
    limitations: ['Plans can be wrong or stale', 'Re-planning costs time and tokens', 'Planner and executor can disagree'],
    useCases: ['Data migration and reporting runbooks', 'Multi-step IT operations', 'Research tasks with clear phases'],
    security: ['Approve plans that include sensitive actions', 'Executor enforces permissions, not the plan text', 'Treat retrieved content as untrusted when planning'],
    failure: ['Re-plan on step failure', 'Checkpoint after each executed step', 'Abort and report when re-plan limit is reached'],
    implementations: [
      { tech: AF, support: 'building-blocks', note: 'Planning and todos; Magentic task ledger' },
      { tech: CS, support: 'feature', note: 'Generative orchestration builds and executes a plan' },
      { tech: FD, support: 'building-blocks', note: 'Agent Framework orchestration run as a Foundry hosted agent, or a visual, low-code orchestration that calls Foundry agents from Azure Logic Apps (preview). Foundry’s visual workflows retired Dec 1, 2026' },
    ],
    docs: [D.afPlanning, D.afMagentic, D.csGenOrch],
  },

  {
    id: 'evaluator', name: 'Evaluator–optimizer orchestration', category: 'Quality control pattern',
    support: 'building-blocks', supportNote: 'Documented by Microsoft as a form of the maker-checker loop; build with group chat or custom loops.',
    technical: 'A generator produces output and an evaluator scores it against criteria; failing outputs return with feedback until they pass or an iteration cap is reached.',
    execution: 'Generate–evaluate loop', complexity: 'Medium', coordination: 'Score threshold controls the loop',
    latency: { level: 'High', note: 'Each iteration repeats generation and evaluation' },
    scalability: 'Cost grows with iterations; cap iterations per request.',
    predictability: { level: 'Medium', note: 'Bounded by the iteration cap' },
    human: { level: 'Optional', note: 'Not in the loop: people define the quality criteria and periodically audit the evaluator.' },
    whenToUse: ['Quality can be measured with clear criteria', 'Output quality matters more than speed', 'Iterative improvement of drafts or code'],
    whenToAvoid: ['No reliable evaluation criteria', 'Latency-critical responses', 'Single-pass output is already good enough'],
    advantages: ['Measurable quality improvements', 'Separates creation from judgement', 'Evaluator criteria are auditable'],
    limitations: ['Evaluator can be miscalibrated', 'Loops add cost and latency', 'Risk of overfitting to the evaluator'],
    useCases: ['Marketing or proposal copy refinement', 'Code generation with test-based evaluation', 'Translation quality improvement'],
    security: ['Evaluator should not see secrets it doesn’t need', 'Guard against prompt injection in generated content', 'Record scores for audit'],
    failure: ['Iteration cap with best-so-far fallback', 'Escalate to a human when the cap is reached', 'Return a quality warning with the result'],
    implementations: [
      { tech: AF, support: 'building-blocks', note: 'Group chat with a custom manager, or custom workflow loop' },
      { tech: FD, support: 'building-blocks', note: 'Agent evaluators for scoring criteria' },
      { tech: CS, support: 'custom', note: 'Custom topic/flow logic' },
    ],
    docs: [D.azMakerChecker, D.afGroup, D.foundryEvals],
  },
  {
    id: 'makerchecker', name: 'Maker–checker orchestration', category: 'Quality control pattern',
    support: 'building-blocks', supportNote: 'A turn-based form of group chat orchestration (Azure Architecture Center).',
    technical: 'A maker proposes a deliverable or action; an independent checker validates it against defined rules and either approves it or returns it with feedback, until approval or an iteration cap. This explorer adds an outright reject outcome as an illustrative extension.',
    execution: 'Turn-based propose–verify loop', complexity: 'Medium', coordination: 'Checker decision: approve or send back (reject is an illustrative extension)',
    latency: { level: 'Medium', note: 'At least two turns; rework adds more' },
    scalability: 'Scales well; checker rules must stay clear as volume grows.',
    predictability: { level: 'High', note: 'Explicit acceptance criteria and iteration cap' },
    human: { level: 'Optional', note: 'The checker can be an agent or a person; regulated work often requires a human checker or sign-off.' },
    whenToUse: ['Four-eyes control and segregation of duties', 'Regulated or financial actions', 'Clear acceptance criteria exist'],
    whenToAvoid: ['No objective rules for the checker', 'Low-risk, high-volume actions', 'Real-time interactions'],
    advantages: ['Independent verification', 'Explicit approve or rework outcomes', 'Strong audit trail'],
    limitations: ['Checker and maker can share blind spots', 'Rework loops add latency', 'Needs maintained acceptance criteria'],
    useCases: ['Payment and invoice approval', 'Configuration change review', 'Regulatory document validation'],
    security: ['Separate identities and permissions for maker and checker', 'Checker cannot be bypassed by the maker', 'Log each decision with reason'],
    failure: ['Iteration cap with escalation to a human reviewer, or the best result with a quality warning', 'If you add a reject outcome, make rejected work terminate cleanly', 'Persist state at decision points'],
    implementations: [
      { tech: AF, support: 'building-blocks', note: 'Group chat orchestration with a turn-based manager' },
      { tech: CS, support: 'custom', note: 'Custom flow; human approval for critical actions' },
      { tech: FD, support: 'building-blocks', note: 'Agent Framework orchestration run as a Foundry hosted agent, or a visual, low-code orchestration that calls Foundry agents from Azure Logic Apps (preview). Foundry’s visual workflows retired Dec 1, 2026' },
    ],
    docs: [D.azMakerChecker, D.afGroup],
  },
  {
    id: 'reflection', name: 'Reflection pattern', category: 'Reasoning technique',
    support: 'custom', supportNote: 'A prompting/loop technique inside one agent; no dedicated platform orchestration.',
    technical: 'One agent generates an answer, critiques its own output and refines it, repeating while improvement is needed.',
    execution: 'Self-critique loop in one agent', complexity: 'Low', coordination: 'None between agents; self-review step',
    latency: { level: 'Medium', note: 'Each reflection round adds a model call' },
    scalability: 'Cheap to add; cost scales with reflection rounds.',
    predictability: { level: 'Medium', note: 'Bounded rounds; critique quality varies' },
    human: { level: 'Optional', note: 'Not in the loop; self-critique does not replace independent or human review for high-stakes output.' },
    whenToUse: ['Cheap quality boost without extra agents', 'Drafting, summarization and reasoning tasks', 'Prototype before a full evaluator'],
    whenToAvoid: ['Independent verification is required (use maker–checker)', 'Strict latency budgets', 'The model can’t judge the domain reliably'],
    advantages: ['Simple to implement', 'No extra agent infrastructure', 'Often improves clarity and completeness'],
    limitations: ['Same model judges itself — shared blind spots', 'Can over-edit or drift', 'Not a substitute for independent review'],
    useCases: ['Email and report drafting', 'Answer self-checking before sending', 'Code explanation refinement'],
    security: ['Self-review is not a security control', 'Keep content filtering on every round', 'Don’t grant extra tools for reflection'],
    failure: ['Cap the number of rounds', 'Stop when no meaningful change is detected', 'Fall back to the first acceptable draft'],
    implementations: [
      { tech: AF, support: 'building-blocks', note: 'Bounded looping in an agent or a custom workflow loop' },
      { tech: FD, support: 'custom', note: 'Prompt design within an agent' },
      { tech: CS, support: 'custom', note: 'Prompt design within an agent' },
    ],
    docs: [D.afLooping, D.selfRefine, D.reflexion, D.azMakerChecker],
  },
  {
    id: 'react', name: 'ReAct (reasoning and acting) pattern', category: 'Reasoning technique',
    support: 'building-blocks', supportNote: 'Agents’ tool-calling loops follow a reason–act–observe cycle; explicit ReAct prompting is custom.',
    technical: 'The agent alternates reasoning, acting with a tool and observing the result, deciding each next step from what it just learned until the task is done.',
    execution: 'Iterative reason–act–observe loop', complexity: 'Medium', coordination: 'Single agent with tools',
    latency: { level: 'Medium', note: 'Grows with the number of tool calls' },
    scalability: 'Scales per request; bound iterations to control cost.',
    predictability: { level: 'Low', note: 'Next action depends on each observation' },
    human: { level: 'Optional', note: 'Approval before tool calls that change data; people review reasoning traces when a loop misbehaves.' },
    whenToUse: ['Tool-heavy tasks where each step depends on the last result', 'Lookup–compute–decide workflows', 'Exploratory troubleshooting'],
    whenToAvoid: ['The steps are known in advance (use a workflow)', 'Tools have costly or irreversible side effects without approval', 'Strict latency budgets'],
    advantages: ['Grounds reasoning in real tool results', 'Handles unexpected intermediate results', 'Transparent step trace'],
    limitations: ['Can loop or wander', 'Many tool calls raise cost', 'Sensitive to tool descriptions'],
    useCases: ['Sales data analysis via APIs', 'IT troubleshooting with diagnostic tools', 'Customer account investigations'],
    security: ['Tool calls are model-generated — validate and authorize them', 'Approval for high-risk tools', 'Treat tool outputs as untrusted input (indirect prompt injection)'],
    failure: ['Maximum iterations per request', 'Handle tool errors as observations, not crashes', 'Return a partial answer with explanation'],
    implementations: [
      { tech: AF, support: 'building-blocks', note: 'Agent tool-calling loop with iteration limits and tool approval' },
      { tech: FD, support: 'building-blocks', note: 'Agent Service agents with tools' },
      { tech: CS, support: 'building-blocks', note: 'Generative orchestration selects and chains tools' },
    ],
    docs: [D.react, D.afTools, D.afToolApproval, D.xpia],
  },

  {
    id: 'consensus', name: 'Consensus orchestration', category: 'Coordination mechanism',
    support: 'building-blocks', supportNote: 'Parallel answers plus a custom voting/aggregation step.',
    technical: 'Several agents answer the same question independently; a voting or aggregation step selects the majority or best-supported answer.',
    execution: 'Parallel answers + vote', complexity: 'Medium', coordination: 'Voting or weighted aggregation',
    latency: { level: 'Low', note: 'Parallel answers; one aggregation step' },
    scalability: 'More voters improve robustness but raise cost linearly.',
    predictability: { level: 'Medium', note: 'Vote rule is deterministic; answers vary' },
    human: { level: 'Optional', note: 'Escalate to a person when agents disagree or confidence is low.' },
    whenToUse: ['High-stakes classifications or decisions', 'Reducing variance of single-model answers', 'Answers can be compared or counted'],
    whenToAvoid: ['Open-ended creative outputs that can’t be compared', 'Tight cost budgets', 'Voters share the same blind spots'],
    advantages: ['More robust than a single answer', 'Simple, explainable decision rule', 'Parallel and fast'],
    limitations: ['Correlated errors defeat voting', 'Ties need a rule', 'Higher cost per decision'],
    useCases: ['Fraud or risk classification', 'Content moderation decisions', 'Document labelling'],
    security: ['Independent voters with consistent filtering', 'Protect the aggregation step from tampering', 'Log every vote'],
    failure: ['Tie-break or escalate to a human', 'Quorum rule when voters fail', 'Flag low-agreement results'],
    implementations: [
      { tech: AF, support: 'building-blocks', note: 'Concurrent orchestration with a custom aggregator' },
      { tech: FD, support: 'custom', note: 'Custom aggregation logic' },
      { tech: CS, support: 'custom', note: 'Custom logic' },
    ],
    docs: [D.afConc, D.azPatterns],
  },
  {
    id: 'debate', name: 'Debate orchestration', category: 'Coordination mechanism',
    support: 'building-blocks', supportNote: '“Multiagent debate” is documented as a form of group chat orchestration.',
    technical: 'Agents argue opposing positions and rebut each other over several rounds; a judge weighs the arguments and decides.',
    execution: 'Adversarial multi-round conversation', complexity: 'Medium', coordination: 'Turn-based debate with a judge',
    latency: { level: 'High', note: 'Multiple argument and rebuttal rounds' },
    scalability: 'Best with few debaters; context grows each round.',
    predictability: { level: 'Low', note: 'Outcome depends on argument quality' },
    human: { level: 'Optional', note: 'A person can act as the judge, or review the judge’s decision.' },
    whenToUse: ['Decisions with real trade-offs', 'Stress-testing a proposal', 'Surfacing risks before approval'],
    whenToAvoid: ['Factual lookups with a single right answer', 'Time-sensitive work', 'No clear judging criteria'],
    advantages: ['Exposes weaknesses and counter-arguments', 'Transparent reasoning record', 'Improves decision quality on trade-offs'],
    limitations: ['Costly and slow', 'Judge bias decides the outcome', 'Can loop without convergence'],
    useCases: ['Architecture decision reviews', 'Investment or vendor selection', 'Policy impact assessment'],
    security: ['Debaters are read-only', 'Judge criteria documented and versioned', 'Keep the transcript for audit'],
    failure: ['Fixed number of rounds', 'Judge decides or escalates on deadlock', 'Fallback to human decision'],
    implementations: [
      { tech: AF, support: 'building-blocks', note: 'Group chat orchestration with debater and judge roles' },
      { tech: FD, support: 'building-blocks', note: 'Agent Framework orchestration run as a Foundry hosted agent, or a visual, low-code orchestration that calls Foundry agents from Azure Logic Apps (preview). Foundry’s visual workflows retired Dec 1, 2026' },
      { tech: CS, support: 'custom', note: 'Custom logic' },
    ],
    docs: [D.azPatterns, D.afGroup, D.debate],
  },

  {
    id: 'event', name: 'Event-driven orchestration', category: 'Execution model',
    support: 'building-blocks', supportNote: 'Combine agents with event triggers or an event broker; not an agent orchestration itself.',
    technical: 'Agents subscribe to events (records, schedules, messages) published through a broker and react asynchronously; producers don’t know which agents consume an event.',
    execution: 'Asynchronous publish–subscribe', complexity: 'High', coordination: 'Event broker and subscriptions',
    latency: { level: 'Low', note: 'Near real time per event; end-to-end is eventually consistent' },
    scalability: 'Highly scalable and decoupled; consumers scale independently.',
    predictability: { level: 'Medium', note: 'Ordering and delivery need explicit design' },
    human: { level: 'Optional', note: 'Not per event: people monitor the stream, handle dead-lettered events and approve high-impact actions.' },
    whenToUse: ['Agents must react to business events without a user prompt', 'Many consumers for the same events', 'Decoupled, independently scaled components'],
    whenToAvoid: ['Simple request–response interactions', 'Strong consistency required across services', 'Team lacks async operations experience'],
    advantages: ['Proactive, autonomous agents', 'Loose coupling between producers and agents', 'Independent scaling'],
    limitations: ['Eventual consistency', 'Ordering, duplicate and lost-event handling', 'Harder end-to-end tracing'],
    useCases: ['Agent reacting to new Dataverse/CRM records', 'Scheduled reporting agents', 'Order and notification processing'],
    security: ['Minimize sensitive data in event payloads', 'Triggered agents may run with the maker’s credentials — scope them', 'Authenticate publishers and subscribers'],
    failure: ['Idempotent consumers and retries', 'Dead-letter queues for failed events', 'Correlation IDs for tracing'],
    implementations: [
      { tech: CS, support: 'feature', note: 'Event triggers for autonomous agents' },
      { tech: 'Azure Event Grid / Service Bus', support: 'building-blocks', note: 'Broker events to agent endpoints (e.g. via Azure Functions)' },
      { tech: AF, support: 'custom', note: 'Host workflows behind your event consumers' },
    ],
    docs: [D.csTriggers, D.azEvent, D.eventGrid],
  },
  {
    id: 'human', name: 'Human-in-the-loop (HITL)', category: 'Governance approach',
    support: 'native', supportNote: 'Agent Framework workflows support human-in-the-loop requests and tool approval.',
    technical: 'Execution pauses at defined checkpoints for a person to approve, revise or reject an agent’s proposal before it continues; approval can be scoped to specific tool calls.',
    execution: 'Pause–resume at approval gates', complexity: 'Medium', coordination: 'Human decision at defined checkpoints',
    latency: { level: 'High', note: 'Waits for human response time' },
    scalability: 'Limited by reviewer capacity; scope approvals to high-risk actions only.',
    predictability: { level: 'High', note: 'Explicit gates and outcomes' },
    human: { level: 'Required', note: 'Required by design: the workflow pauses until a person approves, requests changes or rejects.' },
    whenToUse: ['Irreversible, financial or regulated actions', 'Low model confidence', 'Building trust before more autonomy'],
    whenToAvoid: ['High-volume, low-risk actions', 'Real-time interactions', 'Gates with no meaningful human judgement'],
    advantages: ['Accountability and oversight', 'Catches errors before side effects', 'Supports regulatory compliance'],
    limitations: ['Slower throughput', 'Reviewer fatigue and rubber-stamping', 'Needs durable state while waiting'],
    useCases: ['Refunds and payments', 'Publishing external communications', 'Access or configuration changes'],
    security: ['Show reviewers the exact tool call and arguments', 'Authenticate and authorize approvers', 'Audit every decision'],
    failure: ['Persist state at gates to resume without replay', 'Timeouts with a safe default (reject or escalate)', 'Revise loops with a cap'],
    implementations: [
      { tech: AF, support: 'native', note: 'Human-in-the-loop requests and tool approval in workflows and orchestrations' },
      { tech: CS, support: 'feature', note: 'Makers can require user confirmation before tools that modify data; agent flows add multistage approvals' },
      { tech: FD, support: 'building-blocks', note: 'Agent Framework orchestration run as a Foundry hosted agent, or a visual, low-code orchestration that calls Foundry agents from Azure Logic Apps (preview). Foundry’s visual workflows retired Dec 1, 2026' },
    ],
    docs: [D.afHitl, D.afToolApproval, D.azImpl, D.afCheckpoints, D.csGenFaq, D.csFlowApprovals],
  },
  {
    id: 'hybrid', name: 'Hybrid orchestration', category: 'Composite architecture',
    support: 'building-blocks', supportNote: 'A composition of several patterns; each part maps to its own support level.',
    technical: 'Combines patterns per stage — for example supervisor delegation, parallel specialists, aggregation, evaluation and human approval — because different stages have different needs.',
    execution: 'Mixed: sequential stages with parallel and gated steps', complexity: 'High', coordination: 'Workflow graph combining multiple patterns',
    latency: { level: 'High', note: 'Sum of the stages it combines' },
    scalability: 'Each stage scales on its own terms; overall cost needs monitoring.',
    predictability: { level: 'Medium', note: 'Structure is fixed; dynamic stages vary' },
    human: { level: 'Required', note: 'Required at the final gate in this design: a person approves before the result is published.' },
    whenToUse: ['Complex business processes with quality and governance needs', 'Different stages have different characteristics', 'Production systems that need both control and adaptability'],
    whenToAvoid: ['A single basic pattern is enough', 'Teams can’t yet operate multi-agent systems', 'Early prototypes'],
    advantages: ['Right pattern for each stage', 'Governance built into the flow', 'Balances predictability and flexibility'],
    limitations: ['Highest design and testing effort', 'More failure modes', 'Harder to explain end-to-end'],
    useCases: ['Loan or claims processing', 'Enterprise report generation with approval', 'Procurement workflows'],
    security: ['Apply controls per stage (tools, data, approvals)', 'End-to-end tracing across stages', 'Human approval before external side effects'],
    failure: ['Checkpoint between stages', 'Stage-level retries and fallbacks', 'Clear escalation path'],
    implementations: [
      { tech: AF, support: 'building-blocks', note: 'Combine built-in orchestrations, edges and sub-workflows' },
      { tech: FD, support: 'building-blocks', note: 'Agent Framework orchestration run as a Foundry hosted agent, or a visual, low-code orchestration that calls Foundry agents from Azure Logic Apps (preview). Foundry’s visual workflows retired Dec 1, 2026' },
      { tech: CS, support: 'building-blocks', note: 'Generative orchestration with child/connected agents and approvals' },
    ],
    docs: [D.azPatterns, D.azAppDesign, D.afSub],
  },
];

// ---- Implementation considerations: the design decisions to settle before building each pattern ----
// Platform-specific points restate Microsoft Learn (linked in each pattern's documentation); the rest is general design
// guidance, not a platform capability claim.
const CONSIDERATIONS: Record<string, string[]> = {
  sequential: [
    'Define what each stage passes on (a compact result, not the whole transcript) so the context does not grow with every step.',
    'Make stages idempotent and checkpoint between them so a failed run can resume from the last completed stage.',
    'Sequential orchestration does not pause for free-form input on its own: use tool approval, or a request port in a custom workflow, where a person must act between stages.',
  ],
  concurrent: [
    'Decide the aggregation rule up front (merge, rank or summarize) and how to handle agents that disagree.',
    'Set a timeout per branch and decide whether a result can be returned when a branch fails or is late.',
    'Parallel branches multiply model calls per request: check model quota, rate limits and cost before adding branches.',
  ],
  groupchat: [
    'Choose a speaker-selection strategy (round-robin, prompt-based or custom) and an objective termination condition.',
    'Keep the group small: Microsoft guidance suggests three or fewer agents so the conversation stays controllable.',
    'Every agent receives the synchronized history before its turn, so long chats grow the context: cap the number of rounds.',
  ],
  handoff: [
    'Write precise agent descriptions and handoff rules; ambiguous ones cause wrong transfers or agents passing work back and forth.',
    'Decide what context travels with a handoff and what each specialist is allowed to see and do.',
    'Handoff is interactive by default: when an agent answers without handing off, control returns to the user, so design for multi-turn conversations.',
  ],
  magentic: [
    'Set the inner-loop limits (maximum rounds, stalls before replanning and plan resets) to bound cost and runtime.',
    'Decide whether plan review is on; its default differs between Python (off) and .NET (on).',
    'Use the plan-created, replanned and progress-ledger events for tracing and to show progress to users.',
  ],
  single: [
    'Keep the tool set focused and well described: tool descriptions drive which tool the model chooses.',
    'Set an iteration or tool-call limit, and require approval for tools with side effects.',
    'Split into specialized agents only when one agent’s instructions, tools or permissions become hard to manage.',
  ],
  supervisor: [
    'Give each worker a narrow description and explicit inputs and outputs so the supervisor can delegate and combine reliably.',
    'Decide which agent writes the final answer; in Copilot Studio, tell subagents they are subagents so only one agent responds per turn.',
    'For Copilot Studio connected agents, decide whether to pass the conversation history: the setting is on by default.',
  ],
  hierarchical: [
    'Keep the tree shallow: every extra level adds model calls, latency and another place where context can be lost.',
    'Define the contract between levels (task in, result out) and enforce permissions at every level, not only the root.',
    'Use sub-workflows with checkpointing so one branch can be retried without rerunning the whole tree.',
  ],
  router: [
    'Always define a default route for requests that match no specialist (switch-case edges support a default case).',
    'Prefer deterministic rules for well-known intents and model-based routing only where intent is ambiguous.',
    'Log every routing decision and its reason so misroutes can be measured and corrected.',
  ],
  swarm: [
    'Bound the run with a maximum number of transfers or turns; without a controller, peers can pass work around indefinitely.',
    'Define which peers may contact which, and what each one is allowed to do.',
    'Plan observability from the start: with no central coordinator, correlation IDs are the only way to follow a task.',
  ],
  planner: [
    'Make the plan a structured, inspectable artifact (for example a todo list), not free text.',
    'Decide when the executor may ask for a new plan, and cap the number of re-plans.',
    'In Agent Framework, todo tracking records progress but does not re-invoke the agent: pair it with a bounded loop to run a plan to completion.',
  ],
  evaluator: [
    'Write explicit, testable acceptance criteria for the evaluator; vague criteria produce inconsistent scores.',
    'Set an iteration cap and a fallback for when it is reached, such as the best version with a quality warning, or escalation to a person.',
    'Consider a different model or prompt for the evaluator so it does not share the generator’s blind spots.',
  ],
  makerchecker: [
    'Give the checker clear acceptance criteria so its approve and rework decisions are consistent.',
    'Run the loop as a turn-based sequence driven by the chat manager, with an iteration cap and defined fallback behavior.',
    'Keep maker and checker identities and permissions separate so the maker can never approve its own work.',
  ],
  reflection: [
    'Cap the number of self-review rounds: each one adds latency and cost, and more rounds do not always improve the result.',
    'Give the agent concrete review criteria rather than a generic instruction to check its work.',
    'Switch to an independent reviewer (evaluator–optimizer or maker–checker) when self-review is not enough for the risk involved.',
  ],
  react: [
    'Set a maximum number of reason–act cycles and a timeout for each tool call.',
    'Treat tool results as untrusted input: they can carry indirect prompt injection.',
    'Require approval for tools that change data or systems.',
  ],
  consensus: [
    'Choose and document the voting rule (majority, weighted or unanimous) and the tie-break.',
    'Make voters genuinely independent (different prompts, data or models), or the votes can repeat the same error.',
    'Decide what happens without a clear majority, for example escalation to a person.',
  ],
  debate: [
    'Define the judge’s decision criteria before the debate starts.',
    'Cap the number of rounds to control cost and repetition.',
    'Ask the judge to record its reasoning so the decision can be audited.',
  ],
  event: [
    'Make agent handlers idempotent: event brokers can deliver the same event more than once.',
    'Validate and filter event payloads before they reach an agent; trigger data can contain unintended or sensitive content.',
    'With no user present, a tool call can fail when required input is missing: describe inputs clearly and test with representative event payloads.',
  ],
  human: [
    'Decide which actions need approval, who approves, and how long a request may wait before it times out or escalates.',
    'Persist workflow state with checkpoints so a run can wait for a person and resume later.',
    'A runtime confirmation is not a business approval: use a formal approval step where policy requires one.',
  ],
  hybrid: [
    'Map each stage to the pattern it uses, and set limits, failure handling and approvals per stage.',
    'Place automated evaluation before the human step so people review fewer, better candidates.',
    'Trace the whole run end to end with one correlation ID across stages and agents.',
  ],
};
// ---- Relative operational cost: a qualitative comparison between these patterns, judged from the workflow itself
// (how many model calls and how much context a typical request involves). Not a price and not a measured benchmark:
// real cost depends on models, prompts, tools, data volume and traffic. ----
const C = (level: Level, note: string) => ({ level, note });
const COST: Record<string, { level: Level; note: string }> = {
  sequential: C('Medium', 'One model call per stage; grows with the number of stages and the context passed forward.'),
  concurrent: C('High', 'Every agent runs on every request, plus an aggregation step.'),
  groupchat: C('High', 'Several turns per round, and each agent re-reads the shared history.'),
  handoff: C('Medium', 'Usually triage plus one or two specialists; each extra handoff adds calls.'),
  magentic: C('High', 'Planning, a progress check after each step and re-planning add manager calls on top of the specialists’ work.'),
  single: C('Low', 'One agent; cost follows the number of tool-calling turns a task needs.'),
  supervisor: C('Medium', 'Supervisor calls plus one call per delegated worker task.'),
  hierarchical: C('High', 'Every level adds supervisor calls on top of the workers’ calls.'),
  router: C('Low', 'A routing step plus one specialist; rule-based routing avoids even the routing model call.'),
  swarm: C('High', 'Peer-to-peer exchanges are hard to bound; cost depends on how many transfers happen.'),
  planner: C('Medium', 'One planning call plus one call per step; each re-plan adds more.'),
  evaluator: C('Medium', 'At least two calls per iteration (generate and evaluate); the iteration cap bounds the total.'),
  makerchecker: C('Medium', 'At least two calls per round (maker and checker); rework rounds add more.'),
  reflection: C('Medium', 'One agent, but every review-and-refine round is extra calls.'),
  react: C('Medium', 'One agent over several reason–act cycles; tools can add their own cost.'),
  consensus: C('High', 'Every voter answers every request, so cost scales with the number of voters.'),
  debate: C('High', 'Two debaters over several rounds, plus a judge.'),
  event: C('Medium', 'Agents run only when events arrive, so cost follows event volume rather than user requests.'),
  human: C('Low', 'Few extra model calls; the main cost is reviewers’ time and longer-running workflows.'),
  hybrid: C('High', 'Parallel specialists, an evaluator and human review: the sum of its parts.'),
};
// ---- Content freshness ----
// REVIEWED: the date a person (or a supervised review) last checked the pattern's technical content against the
// sources below. Update it by hand only after an actual review; never derive it from the build or deploy date.
// Versions and availability are recorded only as stated in Microsoft Learn on that date (links in `source`).
const REVIEWED = '2026-12-11';                                                   // full technical review of all 20 patterns
const AFv = { name: 'Microsoft Agent Framework', version: 'Python 1.26 release line' };
const FDv = { name: 'Microsoft Foundry Agent Service' }, CSv = { name: 'Copilot Studio' };
const AV = {
  afOrch: { tech: 'Agent Framework orchestrations (Python package)', status: 'Released', note: 'Released package since the 1.23 cohort (October 2026).', source: D.afPyChanges },
  hosted: { tech: 'Foundry hosted agents', status: 'Generally available', note: 'Managed hosting is GA; the Python Agent Framework hosting integration is prerelease.', source: D.afHosting },
  fdWorkflows: { tech: 'Foundry workflows (visual designer)', status: 'Retired', note: 'Retired December 1, 2026. Microsoft’s migration paths: Agent Framework run as a hosted agent (recommended), Azure Logic Apps for a visual low-code designer, or A2A for simple agent-to-agent calls.', source: D.foundryWorkflows },
  logicApps: { tech: 'Foundry agents in Azure Logic Apps (Standard)', status: 'Preview', note: 'Call and orchestrate Foundry agents from Logic Apps workflows, with event and schedule triggers, connectors and human approval steps.', source: D.laFoundry },
  classicConnected: { tech: 'Foundry classic connected agents', status: 'Deprecated', note: 'Agents (classic) retire March 31, 2027; use agents as tools or A2A.', source: D.foundryClassicConnected },
  taskAgents: { tech: 'Copilot Studio task agents', status: 'Early release', note: 'Available only in early-release environments (Microsoft Copilot harness).', source: D.csTaskAgents },
} satisfies Record<string, Availability>;
const F = (checked: Freshness['checkedAgainst'], availability: Availability[] = []): Freshness => ({ reviewed: REVIEWED, checkedAgainst: checked, availability });
const ALL = [AFv, FDv, CSv];
const FRESHNESS: Record<string, Freshness> = {
  sequential: F(ALL, [AV.afOrch, AV.hosted, AV.fdWorkflows, AV.logicApps]),
  concurrent: F(ALL, [AV.afOrch, AV.hosted, AV.fdWorkflows, AV.taskAgents]),
  groupchat: F(ALL, [AV.afOrch, AV.hosted, AV.fdWorkflows, AV.logicApps]),
  handoff: F(ALL, [AV.afOrch, AV.hosted, AV.fdWorkflows, AV.logicApps]),
  magentic: F(ALL, [AV.afOrch, AV.hosted, AV.fdWorkflows, AV.logicApps]),
  single: F(ALL),
  supervisor: F(ALL, [AV.hosted, AV.classicConnected]),
  hierarchical: F(ALL, [AV.hosted, AV.fdWorkflows, AV.logicApps]),
  router: F(ALL),
  swarm: F(ALL, [AV.afOrch]),
  planner: F(ALL, [AV.hosted, AV.fdWorkflows, AV.logicApps]),
  evaluator: F(ALL, [AV.afOrch]),
  makerchecker: F(ALL, [AV.afOrch, AV.hosted, AV.fdWorkflows, AV.logicApps]),
  reflection: F([AFv, FDv, CSv]),
  react: F(ALL),
  consensus: F(ALL, [AV.afOrch]),
  debate: F(ALL, [AV.afOrch, AV.hosted, AV.fdWorkflows, AV.logicApps]),
  event: F([CSv, { name: 'Azure Event Grid / Service Bus' }, AFv]),
  human: F(ALL, [AV.hosted, AV.fdWorkflows, AV.logicApps]),
  hybrid: F(ALL, [AV.hosted, AV.fdWorkflows, AV.logicApps]),
};
export const patternSpecs: PatternSpec[] = SPECS.map(s => ({ ...s, considerations: CONSIDERATIONS[s.id] ?? [], cost: COST[s.id] ?? C('Medium', ''), freshness: FRESHNESS[s.id] }));
if (import.meta.env?.DEV) patternSpecs.filter(s => !s.freshness).forEach(s => console.warn(`[patterns] no freshness metadata for ${s.id}`));
if (import.meta.env?.DEV) patternSpecs.filter(s => !s.considerations.length).forEach(s => console.warn(`[patterns] no implementation considerations for ${s.id}`));

export const specById = new Map(patternSpecs.map(s => [s.id, s]));

// ---- Pattern catalog: the explorer's text for each pattern (same order as the explorer tabs and diagrams) ----
// group = index in PATTERN_FAMILIES; roles = what Bolt, Nova and Pixel do in the simulation (null = not used).
// Deep links: each pattern has a human-readable slug for ?pattern=<slug> (the tool page keeps the URL in sync).
// Ids stay as they are (the specifications are keyed by id); old ids are still accepted in links.
const SLUGS: Record<string, string> = { groupchat: 'group-chat', single: 'single-agent', planner: 'planner-executor', evaluator: 'evaluator-optimizer',
  makerchecker: 'maker-checker', event: 'event-driven', human: 'human-in-the-loop' };
export const PATTERN_FAMILIES = [
  { label: 'Microsoft Agent Framework', range: '1–5' },
  { label: 'Architectures', range: '6–11' },
  { label: 'Quality & reasoning loops', range: '12–15' },
  { label: 'Collective decisions', range: '16–17' },
  { label: 'Production patterns', range: '18–20' },
];
type Role = [string, string] | null;
export interface Confusion { id: string; text: string }
export interface PatternText { id: string; slug: string; tab: string; group: number; kind: string; title: string; desc: string; use: string; flow: string; roles: [Role, Role, Role];
  /** Plain-language explanation: an everyday analogy for non-specialists. */ analogy: string;
  /** Look-alike patterns and the one real difference (shown as "Often confused with"). */ confusedWith: Confusion[] }

// ---- Plain-language guide: an everyday analogy and the look-alikes for each pattern ----
// Comparisons are stated neutrally (what differs), never which pattern is better.
const GUIDE: Record<string, { analogy: string; confusedWith: Confusion[] }> = {
  sequential: { analogy: 'Like an assembly line: each station finishes its part before the next one starts.', confusedWith: [
    { id: 'planner', text: 'Planner–executor also works step by step, but a planner writes the steps at run time and can change them. Here the order is fixed in advance.' },
    { id: 'handoff', text: 'In handoff, the next agent is chosen as the work unfolds. Here every agent runs, always in the same order.' }] },
  concurrent: { analogy: 'Like three experts reviewing the same file separately, then pooling their notes into one report.', confusedWith: [
    { id: 'consensus', text: 'Consensus also runs agents in parallel, but combines them by voting on one decision. Concurrent merges all the results.' },
    { id: 'supervisor', text: 'A supervisor gives each worker a different sub-task. Concurrent sends the same input to every agent.' }] },
  groupchat: { analogy: 'Like a meeting with a chairperson who decides who speaks next, until the group agrees.', confusedWith: [
    { id: 'debate', text: 'Debate is a group conversation with opposing sides and a judge. Group chat is collaborative.' },
    { id: 'magentic', text: 'Magentic uses the same shared-conversation idea, but its manager also plans, tracks progress and re-plans.' }] },
  handoff: { analogy: 'Like a call centre transferring you to the right department, together with your case notes.', confusedWith: [
    { id: 'router', text: 'A router decides once and the chosen agent finishes the job. In handoff, ownership can move again.' },
    { id: 'supervisor', text: 'A supervisor delegates and gets the work back. In handoff, the new owner keeps the task.' }] },
  magentic: { analogy: 'Like a project manager with a task board: plans the work, assigns it, checks progress and re-plans when things stall.', confusedWith: [
    { id: 'planner', text: 'Planner–executor plans once and re-plans only when a step fails, with one executor. Magentic re-evaluates after every step and chooses among several agents.' },
    { id: 'groupchat', text: 'Group chat’s manager only picks the next speaker. Magentic’s manager plans and tracks progress.' }] },
  single: { analogy: 'Like one skilled professional with a toolbox: they do the whole job, picking up tools as needed.', confusedWith: [
    { id: 'react', text: 'ReAct describes how one agent works step by step (think, act, observe). Single agent describes the architecture: one agent, many tools.' },
    { id: 'supervisor', text: 'Tools are capabilities, not agents. Once the “tools” are themselves agents, it becomes a supervisor.' }] },
  supervisor: { analogy: 'Like a team lead who splits the work, hands parts to team members and puts the results together.', confusedWith: [
    { id: 'handoff', text: 'In handoff, the specialist takes over the task for good. Here results always come back to the supervisor.' },
    { id: 'hierarchical', text: 'Hierarchical stacks supervisors in several levels. Here there is one level of delegation.' }] },
  hierarchical: { analogy: 'Like an organisation chart: a director delegates to managers, who delegate to their own teams.', confusedWith: [
    { id: 'supervisor', text: 'Supervisor has a single level of delegation. Hierarchical has several.' }] },
  router: { analogy: 'Like a reception desk: it reads your request once and sends you to exactly one office.', confusedWith: [
    { id: 'handoff', text: 'In handoff, an agent can pass the work on again. A router’s decision is final.' },
    { id: 'concurrent', text: 'Concurrent sends the input to every agent. A router sends it to exactly one.' }] },
  swarm: { analogy: 'Like colleagues on a shared project passing work directly to whoever is best placed, with no manager.', confusedWith: [
    { id: 'handoff', text: 'Handoff also passes control between peers, but along defined routes, usually with the user in the loop. A swarm is more open and self-organising.' },
    { id: 'groupchat', text: 'Group chat has a manager choosing who speaks. A swarm has no central coordinator.' }] },
  planner: { analogy: 'Like an architect and a builder: one draws up the plan, the other builds it and reports problems.', confusedWith: [
    { id: 'magentic', text: 'Magentic’s manager re-evaluates after every step and picks among several agents. Here one executor follows the plan until a step fails.' },
    { id: 'sequential', text: 'Sequential order is fixed when you design the workflow. Here a planner writes the steps for each request.' }] },
  evaluator: { analogy: 'Like a writer and an editor who scores each draft and sends it back until it meets the bar.', confusedWith: [
    { id: 'makerchecker', text: 'Microsoft’s Azure Architecture Center treats evaluator–optimizer as another name for the maker–checker loop. This explorer separates them for teaching: here the evaluator scores quality against criteria; the maker–checker example frames the checker as a rules-based approval gate.' },
    { id: 'reflection', text: 'In reflection the same agent critiques itself. Here a separate evaluator does the scoring.' }] },
  makerchecker: { analogy: 'Like a bank’s four-eyes rule: one person prepares a payment, another independently approves it.', confusedWith: [
    { id: 'evaluator', text: 'Microsoft documents evaluator–optimizer as another name for maker–checker. This explorer uses the two to contrast a quality-scoring loop with a rules-based approval gate; the distinction is illustrative.' },
    { id: 'human', text: 'Here the checker can be an agent. In human-in-the-loop the approver is always a person.' }] },
  reflection: { analogy: 'Like proofreading your own essay before handing it in.', confusedWith: [
    { id: 'evaluator', text: 'Evaluator–optimizer uses a separate agent to judge the work. Here the same agent reviews its own output, as in Self-Refine. Microsoft also uses “reflection loops” as a name for multi-agent maker–checker loops.' }] },
  react: { analogy: 'Like a detective: think about the next clue, check it, learn from the result and repeat until the case is solved.', confusedWith: [
    { id: 'single', text: 'Single agent is the architecture (one agent with tools). ReAct is the step-by-step way such an agent reasons and acts.' },
    { id: 'planner', text: 'Planner–executor writes the whole plan first. ReAct decides one step at a time from what it just learned.' }] },
  consensus: { analogy: 'Like a jury: members decide independently, then a vote settles the verdict.', confusedWith: [
    { id: 'concurrent', text: 'Concurrent merges every result. Consensus reduces them to one decision by voting.' },
    { id: 'debate', text: 'In debate agents argue with each other and a judge decides. Consensus agents don’t see each other, and a vote decides.' }] },
  debate: { analogy: 'Like a courtroom: two sides argue and rebut each other, then a judge decides.', confusedWith: [
    { id: 'consensus', text: 'Consensus agents decide separately and vote. Debate agents challenge each other’s arguments before a judge decides.' },
    { id: 'groupchat', text: 'Group chat is collaborative. Debate assigns opposing positions on purpose.' }] },
  event: { analogy: 'Like a smoke alarm: nothing happens until something occurs, then everyone subscribed to it reacts.', confusedWith: [
    { id: 'concurrent', text: 'Concurrent starts all agents from one request at the same time. Event-driven agents start on their own, whenever events they subscribe to arrive.' },
    { id: 'router', text: 'A router picks one agent per request. An event bus triggers every subscriber.' }] },
  human: { analogy: 'Like a manager’s sign-off: the work waits until a person approves it, asks for changes or rejects it.', confusedWith: [
    { id: 'makerchecker', text: 'In maker–checker the checker can be an agent. Here the decision always belongs to a person.' }] },
  hybrid: { analogy: 'Like a full business process: a lead splits the work, specialists work in parallel, a reviewer checks it and a manager signs off.', confusedWith: [
    { id: 'magentic', text: 'Magentic decides its steps dynamically while it runs. Hybrid combines fixed stages chosen when the workflow is designed.' }] },
};
export const patternCatalog: PatternText[] = ([
  { id: 'sequential', tab: 'Sequential', group: 0, kind: MAF, title: 'Sequential orchestration',
    desc: 'Agents run in a predefined order. Each agent finishes, then passes its output to the next one.',
    use: 'Pipelines where every step depends on the previous one.',
    flow: 'Input, then Agent A, then Agent B, then Agent C, then Output.',
    roles: [['Ingest', 'Pulls a batch of raw, mixed records.'], ['Clean', 'Validates and cleans the batch.'], ['Format', 'Formats and publishes the result.']] },
  { id: 'concurrent', tab: 'Concurrent', group: 0, kind: MAF, title: 'Concurrent (parallel) orchestration',
    desc: 'Several agents work on the same input at the same time, independently. Their results are aggregated into one output.',
    use: 'Independent analyses, multiple viewpoints and faster results.',
    flow: 'Input splits to Agents A, B and C in parallel; their results are aggregated into one output.',
    roles: [['Quality check', 'Scores completeness and accuracy.'], ['Anomaly scan', 'Looks for outliers and suspicious values.'], ['Trend analysis', 'Finds patterns over time.']] },
  { id: 'groupchat', tab: 'Group chat', group: 0, kind: MAF, title: 'Group chat orchestration',
    desc: 'Agents collaborate in one shared conversation. A chat manager decides who speaks next, until the group converges on a final response.',
    use: 'Reviews and decisions that benefit from several viewpoints.',
    flow: 'Input goes to a shared conversation; agents exchange messages through it under a chat manager; then a final response.',
    roles: [['Reviewer', 'Challenges the draft in the thread.'], ['Chat manager', 'Picks the next speaker and closes the chat.'], ['Contributor', 'Fills gaps and confirms the answer.']] },
  { id: 'handoff', tab: 'Handoff', group: 0, kind: MAF, title: 'Handoff orchestration',
    desc: 'An agent transfers responsibility, together with the conversation context, to the specialist best suited to continue. Specialists can hand off again.',
    use: 'Support desks and tasks whose right owner only becomes clear as you go.',
    flow: 'Input, then a triage agent, then the selected specialist, with an additional handoff if required, then Output.',
    roles: [['Triage', 'Decides who should own the request.'], ['Data specialist', 'Owns data issues; hands off reporting work.'], ['Reporting specialist', 'Owns reporting requests.']] },
  { id: 'magentic', tab: 'Magentic', group: 0, kind: MAF, title: 'Magentic orchestration',
    desc: 'A manager plans the work in a task ledger, delegates to specialists, evaluates progress and re-plans until the objective is achieved.',
    use: 'Open-ended problems where the steps are not known in advance.',
    flow: 'Objective, then a manager writes a plan, delegates to specialists, evaluates progress and re-plans if needed, then Output.',
    roles: [['Researcher', 'Gathers data when the manager asks.'], ['Manager', 'Plans, delegates, evaluates and re-plans.'], ['Builder', 'Builds the report from validated data.']] },

  { id: 'single', tab: 'Single agent', group: 1, kind: 'Agentic architecture', title: 'Single-agent orchestration',
    desc: 'One agent reasons, chooses tools, retrieves knowledge and completes the task on its own. Tools are capabilities, not agents.',
    use: 'Focused tasks that one well-equipped agent can handle.',
    flow: 'Input, then one AI agent that calls tools and knowledge sources back and forth, then Output.',
    roles: [null, ['AI agent', 'Reasons, calls tools and answers.'], null] },
  { id: 'supervisor', tab: 'Supervisor', group: 1, kind: 'Agentic architecture', title: 'Supervisor orchestration',
    desc: 'A central supervisor delegates sub-tasks to specialised workers, collects their results and consolidates the answer.',
    use: 'Tasks that split cleanly into specialist sub-tasks.',
    flow: 'Input, then a supervisor delegates to worker agents, results return to the supervisor, then Output.',
    roles: [['Research worker', 'Executes the research sub-task.'], ['Supervisor', 'Delegates, collects and consolidates.'], ['Writing worker', 'Executes the writing sub-task.']] },
  { id: 'hierarchical', tab: 'Hierarchical', group: 1, kind: 'Agentic architecture', title: 'Hierarchical orchestration',
    desc: 'Supervisors are layered: a root supervisor delegates to team leads, who delegate to their own workers. Results roll back up the tree.',
    use: 'Large problems that map onto teams or departments.',
    flow: 'Root supervisor, then department supervisors, then worker agents; results return up through the hierarchy, then Output.',
    roles: [['Data team lead', 'Supervises the ingest and quality workers.'], ['Root supervisor', 'Splits the goal and aggregates the result.'], ['Reporting team lead', 'Supervises the chart and writer workers.']] },
  { id: 'router', tab: 'Router', group: 1, kind: 'Agentic architecture', title: 'Router orchestration',
    desc: 'A router classifies each request once and sends it down the single best path. Ownership is decided up front, not transferred later.',
    use: 'High-volume requests with clear categories.',
    flow: 'Input, then a router selects exactly one of Agent A, B or C, then Output.',
    roles: [['Billing agent', 'Handles billing requests.'], ['Tech-support agent', 'Handles technical requests.'], ['Sales agent', 'Handles sales requests.']] },
  { id: 'swarm', tab: 'Swarm', group: 1, kind: 'Agentic architecture', title: 'Swarm orchestration',
    desc: 'Peer agents communicate directly and delegate work to each other dynamically. There is no permanent central supervisor.',
    use: 'Exploratory work where the best next agent changes as the task evolves.',
    flow: 'Input enters a network of peer agents that talk to each other directly and collaborate, then Output.',
    roles: [['Research peer', 'Starts tasks and answers fact checks.'], ['Analyst peer', 'Analyses and delegates onward.'], ['Writer peer', 'Writes up and can finish the task.']] },
  { id: 'planner', tab: 'Planner–executor', group: 1, kind: 'Agentic architecture', title: 'Planner–executor orchestration',
    desc: 'A planner writes the execution plan and an executor carries it out, asking the planner to re-plan when a step fails.',
    use: 'Multi-step tasks where conditions can change mid-run.',
    flow: 'Input, then a planner writes an execution plan, then an executor runs it, then Output; the executor returns to the planner when re-planning is needed.',
    roles: [null, ['Planner', 'Writes and revises the execution plan.'], ['Executor', 'Runs each step and reports failures.']] },

  { id: 'evaluator', tab: 'Evaluator–optimizer', group: 2, kind: 'Quality control pattern', title: 'Evaluator–optimizer orchestration',
    desc: 'A generator produces a result and an evaluator scores it. Feedback loops back to the generator until the quality bar is met.',
    use: 'Content and code where quality can be measured.',
    flow: 'Input, then a generator, then an evaluator and a quality check: pass goes to the output, fail sends feedback to the generator and repeats.',
    roles: [null, ['Generator', 'Drafts, then improves from feedback.'], ['Evaluator', 'Scores each version against criteria.']] },
  { id: 'makerchecker', tab: 'Maker–checker', group: 2, kind: 'Quality control pattern', title: 'Maker–checker orchestration',
    desc: 'A maker creates a deliverable or proposes an action; an independent checker validates it against set rules and approves it or sends it back for rework. The simulation also shows an illustrative reject outcome.',
    use: 'Regulated work that needs independent, four-eyes control.',
    flow: 'Input, then a maker agent, then a checker agent validates: approved goes to output, rework returns to the maker, and (as an illustrative extension) rejected terminates.',
    roles: [['Maker', 'Prepares the payment request.'], null, ['Checker', 'Independently validates it against the rules.']] },
  { id: 'reflection', tab: 'Reflection', group: 2, kind: 'Reasoning technique', title: 'Reflection pattern',
    desc: 'One agent critiques its own draft, finds weaknesses and refines it before answering. Generation, review and refinement stay inside the same agent.',
    use: 'Better answers without adding more agents.',
    flow: 'Input, then one agent generates, reviews itself and refines, repeating review and refinement if needed, then Output.',
    roles: [null, ['Self-reflecting agent', 'Generates, reviews its own work and refines it.'], null] },
  { id: 'react', tab: 'ReAct', group: 2, kind: 'Reasoning technique', title: 'ReAct (reasoning and acting) pattern',
    desc: 'An agent loops through reasoning, acting with a tool and observing the result, deciding each next step until the task is complete.',
    use: 'Tool-heavy tasks where each step depends on what was just learned.',
    flow: 'Input, then reason, act using tools, observe the result and check if the task is complete: if not, reason again; if yes, Output.',
    roles: [null, ['ReAct agent', 'Thinks, calls a tool, observes, repeats.'], null] },

  { id: 'consensus', tab: 'Consensus', group: 3, kind: 'Coordination mechanism', title: 'Consensus orchestration',
    desc: 'Agents produce recommendations independently; a voting or agreement mechanism consolidates them into one decision.',
    use: 'High-stakes decisions where you want to reduce single-model errors.',
    flow: 'Input goes to Agents A, B and C independently; their recommendations go to a consensus mechanism, then a final decision.',
    roles: [['Voter', 'Recommends option A.'], ['Voter', 'Recommends option B.'], ['Voter', 'Recommends option A.']] },
  { id: 'debate', tab: 'Debate', group: 3, kind: 'Coordination mechanism', title: 'Debate orchestration',
    desc: 'Agents argue opposing positions and rebut each other; a judge weighs the arguments and decides.',
    use: 'Decisions with real trade-offs, and stress-testing conclusions.',
    flow: 'Input, then Agent A and Agent B exchange arguments both ways, then a judge agent, then a final decision.',
    roles: [['Argues for', 'Makes the case to build.'], ['Judge', 'Weighs both sides and decides.'], ['Argues against', 'Makes the case to buy.']] },

  { id: 'event', tab: 'Event-driven', group: 4, kind: 'Execution model', title: 'Event-driven orchestration',
    desc: 'Business events, messages or schedules trigger subscribed agents through an event bus. Agents run asynchronously, each on its own clock.',
    use: 'Reacting to system changes in real time, at scale.',
    flow: 'Business events go to an event bus or message queue, which triggers the subscribed agents asynchronously, producing actions or results.',
    roles: [['Order agent', 'Subscribed to order events.'], ['Report agent', 'Subscribed to the nightly schedule.'], ['Notification agent', 'Also subscribed to order events.']] },
  { id: 'human', tab: 'Human in the loop', group: 4, kind: 'Governance approach', title: 'Human-in-the-loop (HITL)',
    desc: 'A person reviews, approves or adds input before a consequential action runs. The workflow pauses until the decision arrives.',
    use: 'Payments, publishing and any action that needs accountability. Can be added to any pattern.',
    flow: 'Input, then an AI agent, then human review: approved executes the action, revision returns to the agent, rejected terminates.',
    roles: [null, ['AI agent', 'Proposes the action and revises it when asked.'], ['Action executor', 'Runs the action only after approval.']] },
  { id: 'hybrid', tab: 'Hybrid', group: 4, kind: 'Composite architecture', title: 'Hybrid orchestration',
    desc: 'Several patterns combined in one architecture: supervisor delegation, parallel specialists, aggregation, evaluation and human approval.',
    use: 'Complex business processes with quality and governance requirements.',
    flow: 'Input, then a supervisor, then parallel specialist agents, then aggregated results, then an evaluator, then human approval, then Output.',
    roles: [['Research specialist', 'Works in parallel with Pixel.'], ['Supervisor & evaluator', 'Delegates, then evaluates the merged result.'], ['Analysis specialist', 'Works in parallel with Bolt.']] },
] as Omit<PatternText, 'slug' | 'analogy' | 'confusedWith'>[]).map(p => ({ ...p, slug: SLUGS[p.id] ?? p.id, ...GUIDE[p.id] }));
if (new Set(patternCatalog.map(p => p.slug)).size !== patternCatalog.length) throw new Error('[agentic-patterns] pattern slugs must be unique');
export const catalogById = new Map(patternCatalog.map(p => [p.id, p]));
/** Patterns whose agents run at the same time (fan-out, parallel workers, independent voters, asynchronous subscribers). */
export const PARALLEL_PATTERNS = new Set(['concurrent', 'supervisor', 'hierarchical', 'consensus', 'event', 'hybrid']);
if (patternCatalog.some(p => !p.analogy || p.confusedWith.some(c => !catalogById.has(c.id)))) throw new Error('[agentic-patterns] every pattern needs an analogy, and look-alikes must reference existing pattern ids');

// ---- Business areas: a shared vocabulary for each pattern's enterprise use cases (used by the explorer's filters) ----
// Each pattern's areas are taken from its own `useCases` above, so the filter never claims more than the data says.
export const USE_CASE_AREAS = ['Customer service', 'IT operations', 'Finance & risk', 'Documents & compliance', 'Research & analysis',
  'Data & reporting', 'Content & communications', 'Sales & CRM', 'Software & architecture'] as const;
export type UseCaseArea = (typeof USE_CASE_AREAS)[number];
export const useCaseAreasById: Record<string, readonly UseCaseArea[]> = {
  sequential: ['Documents & compliance', 'Content & communications', 'Data & reporting'],
  concurrent: ['Finance & risk', 'Documents & compliance', 'Research & analysis'],
  groupchat: ['Content & communications', 'Documents & compliance', 'Software & architecture'],
  handoff: ['Customer service', 'IT operations', 'Finance & risk'],
  magentic: ['IT operations', 'Research & analysis', 'Data & reporting'],
  single: ['IT operations', 'Sales & CRM'],
  supervisor: ['IT operations', 'Documents & compliance', 'Sales & CRM'],
  hierarchical: ['Data & reporting', 'IT operations'],
  router: ['Customer service', 'IT operations'],
  swarm: ['Research & analysis'],
  planner: ['Data & reporting', 'IT operations', 'Research & analysis'],
  evaluator: ['Content & communications', 'Software & architecture'],
  makerchecker: ['Finance & risk', 'IT operations', 'Documents & compliance'],
  reflection: ['Content & communications', 'Software & architecture'],
  react: ['Sales & CRM', 'IT operations', 'Customer service'],
  consensus: ['Finance & risk', 'Content & communications', 'Documents & compliance'],
  debate: ['Software & architecture', 'Finance & risk', 'Research & analysis'],
  event: ['Sales & CRM', 'Data & reporting'],
  human: ['Finance & risk', 'Content & communications', 'IT operations'],
  hybrid: ['Finance & risk', 'Data & reporting'],
};
