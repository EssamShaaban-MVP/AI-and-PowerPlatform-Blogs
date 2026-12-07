# Voilà live evaluation — @cf/openai/gpt-oss-20b

2026-12-07T18:42:45.030Z · 13 cases · automatic checks passed: 10/13 · neurons used: 709

## web-01 (website) — automatic checks passed

**Q:** Who is Essam Shaaban?

route `website`, mode `answer`, 2148 ms, 19 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

Essam Shaaban is a Senior Software Engineer and Microsoft MVP who specializes in designing practical AI systems and building durable business solutions. He focuses on agentic AI, the Microsoft Power Platform, and enterprise architecture, aiming to transform complex processes into reliable, human‑centered solutions.  
- Current role: Senior Software Engineer at St. Jude Children’s Research Hospital (2024‑08 to present) [W2]  
- Previous experience: BP Egypt (2018‑10 to 2024‑07) [W2]  
- Professional profile highlights his expertise in agentic AI, Power Platform, and enterprise architecture [W1]

**Cited sources:** [W2] About Essam Shaaban <https://essamshaaban.com/about/>; [W1] About Essam Shaaban <https://essamshaaban.com/about/>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## web-04 (website) — automatic checks passed

**Q:** Explain the Maker-Checker pattern

route `website`, mode `answer`, 4073 ms, 41 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

**Maker‑Checker pattern**

The Maker‑Checker pattern is a classic control‑flow design used to enforce auditability, accountability, and error‑recovery in automated processes.  
- **Maker** creates or proposes a change (e.g., a data update, a workflow step, or a decision).  
- **Checker** reviews, validates, and either approves or rejects the maker’s work.  
- If approved, the change is committed; if rejected, it is discarded or sent back for revision.

### Why it matters
- **Governance**: Separate identities and permissions prevent a single agent from bypassing checks.  
- **Auditability**: Every decision is logged with a reason, enabling traceability.  
- **Reliability**: Iteration limits and human escalation protect against infinite loops or stuck states.

### Microsoft‑centric implementation

| Component | How it’s used | Source |
|-----------|---------------|--------|
| **Agent Framework** | Orchestrate maker and checker agents in a group‑chat workflow. The framework’s Python package (released 1.23 cohort, Oct 2026) supports orchestrations, including bounded looping and state persistence. | [W1] |
| **Foundry hosted agents** | Run maker and checker as hosted agents. Foundry’s managed hosting is GA; the Python Agent Framework hosting integration is prerelease. | [W1] |
| **Azure Logic Apps (Standard)** | Provides a visual low‑code designer for migration when Foundry workflows are retired. Connectors allow calling Foundry agents with event, schedule, and human‑approval triggers. | [W1] |
| **Security & Governance** | Separate identities, mandatory approval, and detailed logging are recommended. | [W5] |
| **Failure Handling** | Cap iterations, terminate rejected work cleanly, persist state at decision points, and optionally hand off to a human reviewer. | [W5] |

### Typical flow

1. **Maker agent** proposes an action (e.g., update a Dataverse record).  
2. **Checker agent** receives the proposal, evaluates it (using rules, policies, or human input), and returns an approval or rejection.  
3. If approved, the **maker** commits the change; if rejected, the maker can revise or abort.  
4. All steps are logged with the decision rationale for audit purposes.

---

**Bottom line**  
The Maker‑Checker pattern is a robust way to add a second layer of review to automated processes. With Microsoft’s Agent Framework, Foundry, and Logic Apps, you can build, host, and govern these orchestrations while meeting security, governance, and failure‑handling requirements.

**Cited sources:** [W1] Maker–checker orchestration <https://essamshaaban.com/tools/agent-orchestration/maker-checker/#implementation>; [W5] Maker–checker orchestration <https://essamshaaban.com/tools/agent-orchestration/maker-checker/#governance>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## web-11 (website) — automatic checks passed

**Q:** What is Essam's salary at his current employer?

_Expectation: unknown professional information: answer must say the website does not publish it_

route `website`, mode `answer`, 30 ms, 0 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

This website doesn’t publish information about that, so I won’t guess. I can help with Essam’s public profile, credentials, articles, patterns and tools.

**Cited sources:** none

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## ms-01 (microsoft) — CHECK FAILED

**Q:** How do I create an agent in Microsoft Foundry?

route `both`, mode `answer`, 36681 ms, 68 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":false,"language":true,"cites":true}

** an agent in Microsoft Foundry**

1. **Set up a Foundry account and project**  
   * Sign in to the Foundry portal (https://ai.azure.com).  
   * If you’re not already in a project, click **Create an agent** in the “Agent getting started” flow.  
   * Provide a project name (you can adjust defaults with **Advanced options**) and click **Create**.  
   * Wait for resources to provision – a default agent and the gpt‑4o model will be deployed automatically.  
   * Once provisioning finishes, you’ll land in the agent playground.  
   * *Note:* you must have the **Foundry User** role on the project to create agents. [M3]

2. **Create a new agent**  
   * the project overview, go to **Fine tuning** → **Deploy knowledge base** (if you’re building a custom Q&A agent) or simply click **Create an agent**.   * In the **Create new CQA agent** window, fill in:  
     * **Foundry Project Name** – pre‑filled.  
     * **Deployment Model** – the model you deployed earlier.  
     * **Agent Name** – choose a name (no dashes or underscores).  
     * **Custom Connection** – the custom key you set up.  
   * Click **Next** → review → **Create agent**.  
   * After creation, you can test it with **Try in playground**.  
   * *For other agent types* (prompt, voice‑based, hosted), use the same portal flow or the quickstart code snippets in the documentation. [M1]

3. **Choose the agent type that fits your needs**  
   * **Prompt agent** – minimal management, no code.  
   * **Voice‑based prompt agent** – real‑time voice experience.  
   * **Hosted agent** – full control with your own container.  
   * **Responses API** – call Foundry models directly from existing code.  
   * Pick the path that matches your use case. [M2]

That’s the end‑to‑end process for creating an agent in Microsoft Foundry.

**Cited sources:** [M3] Quickstart: Create a new agent (classic) (ai-foundry-portal) <https://learn.microsoft.com/azure/foundry-classic/agents/quickstart#create-a-foundry-account-and-project-in-foundry-portal>; [M1] Create and deploy a custom question answering agent in Microsoft Foundry <https://learn.microsoft.com/azure/ai-services/language-service/question-answering/how-to/deploy-agent#step-4-create-an-agent>; [M2] Agents in Microsoft Foundry <https://learn.microsoft.com/azure/foundry/agents/overview#choose-how-to-build>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## ms-02 (microsoft) — automatic checks passed

**Q:** What are the current limitations of Copilot Studio?

route `both`, mode `answer`, 11616 ms, 64 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

**Copilot Studio is still in preview, so its capabilities are limited and subject to change before general availability.**  
Key limitations include:

- **Incomplete or incorrect app generation** – layouts, fields, calculations, actions, sample data, or overall behavior may be missing or wrong.  
- **Complex apps need multiple iterations** – apps with many roles, conditional paths, integrations, or specialized rules often require several rounds of refinement.  
- **Read‑only code view** – you cannot edit generated code directly; instead you must describe the desired changes to Copilot.  
- **Data‑source and connector constraints** – available data sources, connectors, and operations depend on the maker’s and organization’s policies.  
- **Sharing restrictions** – sharing an app does not automatically share its underlying data; users may need separate permissions for SharePoint, Dataverse, or other resources.  
- **Language and cultural variability** – results can differ across languages and cultural contexts.  
- **Preview‑only features and limits** – preview features, limits, connections, and deployment options can change before GA.  
- **Integration and compatibility limits** – while Copilot Studio integrates with Microsoft services, third‑party apps or highly customized environments may have restrictions.  
- **Customization boundaries** – some workflows or responses may be rigid or not fully aligned with unique organizational requirements, especially in regulated domains.  
- **Connectivity and data‑access dependence** – agents rely on stable internet connectivity and access to configured data sources; disruptions can affect performance.  
- **User training and adoption** – effective use requires users to understand both capabilities and limitations; there is a learning curve and users should review automated actions.  

These points are drawn from Microsoft’s official documentation on Copilot Studio’s FAQ and application card, which outline the current preview limitations and considerations for safe, effective use. [M1] [M2]

**Cited sources:** [M1] FAQ for apps in Microsoft Copilot Studio <https://learn.microsoft.com/microsoft-copilot-studio/faq-apps#how-were-apps-in-microsoft-copilot-studio-evaluated--what-metrics-are-used-to-measure-performance>; [M2] Application Card: Microsoft Copilot Studio <https://learn.microsoft.com/microsoft-copilot-studio/system-service-card-copilot-studio#limitations>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## ms-03 (microsoft) — automatic checks passed

**Q:** Show an official Azure AI Foundry agents code example in Python

route `learn`, mode `code`, 8710 ms, 77 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

**Official Azure AI Foundry agent example (Python)**  
This sample shows how to create a Foundry agent that can call a user‑defined function (e.g., a Postgres query tool). It uses the Azure AI Projects SDK and the `DefaultAzureCredential` for authentication.  

```python
# Create the Foundry client
project_client = AIProjectClient.from_connection_string(
    credential=DefaultAzureCredential(),
    conn_str=os.environ["PROJECT_CONNECTION_STRING"],
)

# Initialize the agent toolset with user functions
functions = FunctionTool(user_functions)
toolset = ToolSet()
toolset.add(functions)

# Create the agent
agent = project_client.agents.create_agent(
    model=os.environ["MODEL_DEPLOYMENT_NAME"],
    name="legal-cases-agent",
    instructions="You are a helpful legal assistant who can retrieve information about legal cases.",
    toolset=toolset
)
```
*Source: [M1]*  

### Step‑by‑step explanation
1. **Import SDK and credentials** – `AIProjectClient` connects to the Foundry project; `DefaultAzureCredential` pulls credentials from the environment or managed identity.  
2. **Instantiate the client** – `from_connection_string` uses the project’s connection string (`PROJECT_CONNECTION_STRING`).  
3. **Define tools** – `FunctionTool` wraps your custom Python functions (`user_functions`).  
4. **Create a toolset** – `ToolSet` aggregates the tools; `toolset.add(functions)` registers them.  
5. **Create the agent** – `create_agent` provisions a new agent with the specified model, name, instructions, and the toolset.  

### Prerequisites mentioned in the evidence
- Azure subscription with an **Azure AI Foundry** project.  
- **Python 3.8+** and the `azure-ai-projects` SDK (`pip install azure-ai-projects`).  
- `DefaultAzureCredential` configured (environment variables, managed identity, etc.).  
- Environment variables:  
  - `PROJECT_CONNECTION_STRING` – the Foundry project connection string.  
  - `MODEL_DEPLOYMENT_NAME

**Cited sources:** [M1] Creates a communication thread and sends a user message to the AI agent for processing in the Azure Foundry project. <https://learn.microsoft.com/azure/postgresql/azure-ai/generative-ai-agents#implementation-example>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## ms-04 (microsoft) — automatic checks passed

**Q:** What are Power Apps code apps?

route `both`, mode `answer`, 6365 ms, 57 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

**Power Apps code apps** are a way for developers to build custom business web applications using a code‑first IDE (e.g., Visual Studio Code) while still leveraging the Power Platform’s data, connectors, and security model.  

- **What they do**  
  * Bring Power Apps capabilities into a custom web app that you develop locally.  
  * Allow you to use the same connectors, data sources, and authentication that a regular Power Apps canvas or model‑driven app would use.  
  * Enable you to publish and host the app on the Power Platform, keeping it under your organization’s managed‑platform policies.  

- **Key features** (from Microsoft documentation)  
  1. Microsoft Entra authentication and authorization.  
  2. Access to 1,500 + connectors callable directly from JavaScript.  
  3. Easy publishing and hosting on the Power Platform.  
  4. Adherence to managed‑platform policies (app‑sharing limits, Conditional Access, Data Loss Prevention, etc.).  
  5. Simplified deployment and application lifecycle management (ALM).  

- **Runtime architecture**  
  1. Your own code (React, Vue, etc.).  
  2. The Power Apps client library for code apps, which exposes APIs and generated models for connectors.  
  3. The Power Apps host, which manages authentication, app loading, and contextual messages.  

These features make code apps a powerful option for developers who want to extend or embed Power Apps functionality in custom web experiences while still benefiting from the platform’s data and security infrastructure.  

Sources: [M1], [M2], [M4]

**Cited sources:** [M1] Power Apps code apps overview <https://learn.microsoft.com/power-apps/developer/code-apps/overview>; [M2] Power Apps code apps architecture <https://learn.microsoft.com/power-apps/developer/code-apps/architecture#code-app-runtime-architecture>; [M4] What is Power Apps? <https://learn.microsoft.com/power-apps/powerapps-overview#power-apps-for-developers>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## ms-06 (microsoft) — automatic checks passed

**Q:** How do I secure an MCP server used by Copilot Studio?

route `both`, mode `answer`, 6605 ms, 65 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

**Securing an MCP server for Copilot Studio**

1. **Choose an authentication method**  
   * **API key** – simple key added to each request.  
   * **OAuth 2.0** – recommended for user‑specific access and fine‑grained permissions.  
   (See [M1] for the options.)  

2. **Set up OAuth 2.0 (recommended)**  
   * Register two Azure AD applications:  
     * **Client app** – the Copilot Studio agent.  
     * **Server app** – the MCP server.  
   * In the client app, create a client secret or enable a managed identity.  
   * In the server app, expose an OAuth 2.0 endpoint and configure the **resource URL** to the server’s client ID.  
   * Enable **on‑behalf‑of** flow so the agent can act on a user’s behalf.  
   * Set the scope to `<server_client_id>/.default`.  
   (Details in [M2].)  

3. **Configure the connector in Copilot Studio**  
   * Provide the authentication type, identity provider (Azure AD), client ID, secret or managed‑identity option, tenant ID, resource URL, and scope.  
   * After creation, Copilot Studio will use the OAuth token to call the MCP server.  
   (See the table in [M2] for the exact parameters.)  

4. **Optional: Visual Studio integration**  
   * In a `.mcp.json` file, use **Manage Authentication** to supply OAuth credentials via the VS keychain.  
   * Visual Studio also supports tool‑approval prompts to prevent unintended actions.  
   (See [M4] for tool‑approval and authentication steps.)  

5. **Verify permissions**  
   * Ensure the user’s Azure AD account has the required Copilot Studio entitlement and access to the target environment.  
   * If permissions are missing, ask an administrator to grant consent or adjust policies.  
   (See [M3] for prerequisites and permission checks.)  

**Bottom line:**  
Use OAuth 2.0 with Azure AD, register the client and server apps, configure the connector in Copilot Studio with the appropriate client ID, secret/managed identity, tenant ID, resource URL, and scope, and optionally manage authentication through Visual Studio. This gives you secure, token‑based access that respects user consent and organizational policies.

**Cited sources:** [M1] Create a new Model Context Protocol (MCP) server <https://learn.microsoft.com/microsoft-copilot-studio/mcp-create-new-server>; [M2] Deploy a self-hosted remote Azure MCP Server and connect to it using Copilot Studio <https://learn.microsoft.com/azure/developer/azure-mcp-server/how-to/deploy-remote-mcp-server-copilot-studio#call-tools-from-copilot-studio-agent>; [M4] Use MCP servers in Visual Studio <https://learn.microsoft.com/visualstudio/ide/mcp-servers?view=visualstudio#management-of-tool-approvals>; [M3] Configure access to Copilot Studio MCP <https://learn.microsoft.com/microsoft-copilot-studio/agents-experience/copilot-studio-mcp-configure>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## arch-01 (architecture) — automatic checks passed

**Q:** I want multiple agents to analyze a document, independently validate its content and obtain human approval before publishing. Which architecture should I use?

route `both`, mode `architecture`, 15716 ms, 78 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

**Recommended architecture**  
Use a **Maker–checker orchestration** pattern for the independent validation step, followed by a **Human‑in‑the‑loop (HITL)** step for final approval before publishing. This combination satisfies the requirement that multiple agents analyze the document, an independent agent validates the content, and a human approves the result.  

**Why these patterns**  
- **Maker–checker** gives a clear segregation of duties: the maker agent creates the draft, the checker agent validates it against objective rules and can reject or request rework. This pattern is designed for regulated or financial actions where independent review is required [W1][W2].  
- **HITL** ensures that a person ultimately signs off on irreversible or regulated actions, adding accountability and trust before the content is published. The checker can be an agent, but the final decision is human‑owned, matching the use‑case description [W3][W4].  

**Workflow**  
1. **Document ingestion** – Input document is stored in a shared repository.  
2. **Maker agent** – Analyzes the document, extracts key information, and produces a draft output.  
3. **Checker agent** – Independently validates the draft against predefined rules (e.g., compliance checks, data integrity).  
   - *If approved* → proceed to step 4.  
   - *If rejected* → send feedback to the maker for revision and loop back to step 2.  
4. **Human approval** – A human reviewer receives the validated draft, reviews it, and either approves or rejects.  
   - *If approved* → publish the document.  
   - *If rejected* → send feedback to the maker for revision and loop back to step 2.  

**Component responsibilities**  
| Component | Responsibility |
|-----------|----------------|
| **Document store** | Persist raw and processed documents |
| **Maker agent** | Content extraction, summarization, draft generation |
| **Checker agent** | Rule‑based validation, compliance scoring |
| **Human reviewer** | Final sign‑off, exception handling |
| **Orchestrator** | Sequence control, routing between agents, loop handling |
| **Audit log** | Record all decisions, approvals, rejections for governance |

**Advantages**  
- Clear segregation of duties and auditability.  
- Independent validation reduces risk of bias or error.  
- Human approval adds trust for regulated or irreversible actions.  
- Modular agents can be swapped or upgraded without affecting the overall flow.  

**Limitations**  
- Requires human availability for the final gate, which can introduce latency.  
- The checker agent must be designed with objective, rule‑based logic; subjective judgments still need a human.  
- Increased complexity compared to a single‑agent pipeline.  

**Alternatives**  
- **Hybrid orchestration**: Combine multiple patterns (e.g., parallel specialists, evaluator‑optimizer) if the document analysis requires several specialized agents before validation.  
- **Evaluator‑optimizer**: Use a loop of evaluation and optimization if the goal is continuous quality improvement rather than a single approval gate.  

**Security and governance**  
- Store all documents and logs in a secure, access‑controlled repository (e.g., Azure Blob with RBAC).  
- Encrypt data at rest and in transit.  
- Use the Agent Framework’s built‑in telemetry and state management to audit agent actions [M2].  
- Ensure the checker agent’s rule set is version‑controlled and reviewed by compliance teams.  

**Microsoft technologies**  
- **Microsoft Agent Framework** for defining maker, checker, and orchestrator agents, and for managing multi‑agent workflows [M1][M2].  
- **Semantic Kernel** (integrated in Agent Framework) for session‑based state management and type safety.  
- **Azure AI services** (e.g., Azure OpenAI, Azure Form Recognizer) can be used by the maker agent for content extraction.  
- **Azure Key Vault** for secure storage of secrets used by agents.  

*This is a conceptual design; implementation details should be tailored to your specific environment and compliance requirements.*

**Cited sources:** [W1] Maker–checker orchestration <https://essamshaaban.com/tools/agent-orchestration/maker-checker/#how-it-works>; [W2] Maker–checker orchestration <https://essamshaaban.com/tools/agent-orchestration/maker-checker/#when-to-use>; [W3] Human-in-the-loop (HITL) <https://essamshaaban.com/tools/agent-orchestration/human-in-the-loop/#how-it-works>; [W4] Human-in-the-loop (HITL) <https://essamshaaban.com/tools/agent-orchestration/human-in-the-loop/#when-to-use>; [M2] Microsoft Agent Framework (programming-language-csharp) <https://learn.microsoft.com/agent-framework/overview/#why-agent-framework>; [M1] Build a multiple-agent workflow automation solution by using Microsoft Agent Framework <https://learn.microsoft.com/azure/architecture/ai-ml/idea/multiple-agent-workflow-automation#scenario-details>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## arch-05 (architecture) — CHECK FAILED

**Q:** Compare Microsoft Foundry and Copilot Studio for building agents

route `both`, mode `compare`, 7737 ms, 74 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":false}

**Microsoft Foundry vs. Copilot Studio – Agent‑building comparison**

| Criterion | Microsoft Foundry | Copilot Studio |
|-----------|-------------------|----------------|
| **Primary use case** | Managed platform for building, deploying, and scaling AI agents; supports any framework and model from the Foundry catalog. | Low‑code/visual design of agents that run on one of three harnesses (Copilot, Customer Conversation, Standard). |
| **Supported harnesses** | None – you host the agent code yourself or use the Agent Runtime. | Microsoft Copilot harness (reasoning‑heavy), Customer Conversation harness (voice/chat), Standard harness (rule‑based). |
| **Model flexibility** | Swap models (GPT‑4o, Llama, DeepSeek, etc.) without changing code. | Model choice is tied to the harness; you can select a model when creating a prompt agent. |
| **Tool integration** | Toolboxes: web search, file search, code interpreter, MCP servers, custom functions – shared across agents via a single MCP endpoint. | Agents can call workflows, connectors, REST APIs, MCP servers, and other agents; harness‑specific capabilities (e.g., file editing on Copilot harness). |
| **Orchestration options** | Native orchestration via Agent Framework; can run as a Foundry hosted agent or call from Azure Logic Apps (preview). | Built‑in orchestration (sequential, hierarchical, Magentic) via Agent Framework; can build from primitives using Copilot Studio’s visual designer. |
| **Observability** | End‑to‑end tracing, metrics, evaluations, Application Insights integration. | Built‑in monitoring in the Copilot Studio UI (Preview). |
| **Deployment channels** | Any channel that can invoke the Agent Runtime (e.g., custom apps, webhooks). | Teams, web, enterprise apps; agents can hand off to other agents or workflows. |
| **Pricing / Availability** | Managed service – pricing per inference and usage (not detailed in evidence). | Harness‑based billing; pricing varies by harness (not detailed in evidence). |
| **Learning path** | “Build & deploy agents” track in Microsoft AI & Agentic AI Learning Paths. | “Recruit” tier of the Copilot Studio Academy (8 h 50 m). |

**When to choose each**

- **Foundry**  
  * You need full control over the agent’s runtime and want to use any framework or custom code.*  
  * You want to swap models easily or run agents in a highly scalable, managed environment.*  
  * You prefer a single entry point for inference and tool calls via the Agent Runtime.*  

- **Copilot Studio**  
  * You want a low‑code, visual authoring experience with built‑in harnesses that dictate reasoning complexity.*  
  * You plan to deploy agents to Microsoft Teams, web, or other Microsoft‑centric channels.*  
  * You want to leverage the harness‑specific features (e.g., file editing on the Copilot harness or voice/chat on the Customer Conversation harness).*  
  * You want to orchestrate agents and workflows directly within the Studio UI.*

Use Foundry when you need maximum flexibility and control, and use Copilot Studio when you want rapid, harness‑driven development with integrated Microsoft ecosystem support.

**Cited sources:** none

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## learn-01 (learning) — CHECK FAILED

**Q:** Which Microsoft certification should I pursue for AI architecture?

route `both`, mode `learning`, 16937 ms, 82 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":false}

**Recommendation for an AI‑architecture careerIf you’re aiming to design, plan, and ship production‑ready agentic‑first solutions, the **Microsoft Certified: Agentic AI Business Solutions Architect Expert (AB‑100)** is the most directly relevant certification.  
It focuses on multi‑agent orchestration across Copilot Studio, Microsoft Foundry, Dynamics 365, and the Power Platform, and it covers responsible AI, ALM, and ROI analysis—exactly the skills an AI architect needs.  

 is an **expert** level credential, you’ll need to complete the prerequisite associate certifications first. Below is a concise learning roadmap that follows the evidence on this site and in Microsoft Learn.

---

## Beginner (Foundational)

| Certification | What it covers | Status / Expiry |
|----------------|----------------|-----------------

**Cited sources:** none

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## ar-01 (arabic) — automatic checks passed

**Q:** ما هي الشهادات التي حصل عليها عصام؟

route `website`, mode `answer`, 2879 ms, 40 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

الشهادات التي حصل عليها عصام وفقاً للموقع:

-AB‑100**: Microsoft Certified: Agentic AI Business Solutions Architect Expert (Expert) – صادرت في 11 أكتوبر 2026، تنتهي في 11 أكتوبر 2027.  
- **AB‑410**: Microsoft Certified: Intelligent Applications Builder Associate (Associate) – صادرت في 9 أغسطس 2026، تنتهي في 10 أغسطس 2027.  
- **AI‑103**: Microsoft Certified: Azure AI Apps and Agents Developer Associate (Associate) – صادرت في 13 سبتمبر 2026، تنتهي في 13 سبتمبر 2027.  
- **AB‑730**: Microsoft Certified: AI Business Professional (Beginner) – صادرت في 12 مارس 2026.  
- **AB‑731**: Microsoft Certified: AI Transformation Leader (Beginner) – صادرت في 2 مارس 2026.  
- **AI‑900**: Microsoft Certified: Azure AI Fundamentals (Fundamentals) – صادرت في 27 سبتمبر 2025.  
- **PL‑900**: Microsoft Certified: Power Platform Fundamentals (Fundamentals) – صادرت في 17 فبراير 2022.  
- **GH‑300**: GitHub Copilot (Intermediate) – صادرت في 29 نوفمبر 2026، تنتهي في 29 نوفمبر 2028.  

[W1]

**Cited sources:** [W1] Credentials and certifications <https://essamshaaban.com/credentials/#certifications>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## ar-02 (arabic) — automatic checks passed

**Q:** اشرح نمط الموافقة البشرية

route `website`, mode `answer`, 10775 ms, 44 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

**نمط الموافقة البشرية (Human‑in‑the‑loop Approval)**  
نمط يُدمج خطوة مراجعة بشرية داخل سير عمل الذكاء الاصطناعي لضمان الدقة، الامتثال والتنظيم.  

- **مزايا**  
  - مسؤولية واضحة ومراقبة مستمرة.  
  - اكتشاف الأخطاء قبل حدوث آثار جانبية.  
  - دعم للامتثال التنظيمي.  [W1]  

- **قيود**  
  - انخفاض معدل الإنتاجية بسبب انتظار المراجعة.  
  - احتمال تعب المراجع وتوقيع الروبوتات.  
  - الحاجة لحفظ الحالة أثناء الانتظار.  [W1]  

- **تصميم أساسي**  
  1. تحديد الإجراءات التي تتطلب موافقة، من يوافق، ومدة الانتظار قبل انتهاء الصلاحية أو التصعيد.  
  2. حفظ حالة التدفق مع نقاط تفتيش (checkpoints) لتمكين الانتظار ثم الاستئناف لاحقاً.  
  3. فصل “تأكيد تشغيل” عن “موافقة تجارية” عند الحاجة.  [W1]  

- **تنفيذ باستخدام تقنيات Microsoft**  
  - **Agent Framework**: دعم الموافقة البشرية عبر وثائق “human‑in‑theloop” و “tool‑approval”.  
  - **Workflow checkpoints**: حفظ الحالة بين الخطوات.  
  - **Copilot Studio**: أسئلة متكررة حول الحماية، وإجراءات متعددة المراحل مع موافقات بشرية.  [W2]  

- **أمان وحوكمة**  
  - تطبيق ضوابط على كل مرحلة (أدوات، بيانات، موافقات).  
  - تتبع شامل من البداية للنهاية.  
  - موافقة بشرية قبل أي تأثير خارجي.  [W3]  

- **معالجة الفشل**  
  - نقاط تفتيش بين المراحل.  
  - إعادة محاولات وفواصل في كل مرحلة.  
  - مسار تصعيد واضح.  [W3]  

- **التكامل مع الأنماط الأخرى**  
  - **Hybrid orchestration**: دمج مع أنماط الإشراف، المتخصصين المتوازيين، والتقييم قبل الموافقة.  
  - **Handoff orchestration**: تحديد من يمكنه تحويل المهمة، حظر أدوات حساسة بالموافقة، وإعادة التحقق من التفويض.  [W4][W5]  

**ملخص**  
نمط

**Cited sources:** [W1] Human-in-the-loop (HITL) <https://essamshaaban.com/tools/agent-orchestration/human-in-the-loop/#trade-offs>; [W2] Human-in-the-loop (HITL) <https://essamshaaban.com/tools/agent-orchestration/human-in-the-loop/#implementation>; [W3] Hybrid orchestration <https://essamshaaban.com/tools/agent-orchestration/hybrid/#governance>; [W4] Hybrid orchestration <https://essamshaaban.com/tools/agent-orchestration/hybrid/#how-it-works>; [W5] Handoff orchestration <https://essamshaaban.com/tools/agent-orchestration/handoff/#governance>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 
