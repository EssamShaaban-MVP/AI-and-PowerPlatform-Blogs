# Voilà live evaluation — @cf/google/gemma-4-26b-a4b-it

2026-12-07T18:38:35.412Z · 13 cases · automatic checks passed: 12/13 · neurons used: 404

## web-01 (website) — automatic checks passed

**Q:** Who is Essam Shaaban?

route `website`, mode `answer`, 3339 ms, 11 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

Essam Shaaban is a Senior Software Engineer and Microsoft MVP [W1].

According to this website, his professional focus and experience include:

*   **Core Expertise:** He works at the intersection of agentic AI, Microsoft Power Platform, and enterprise architecture, with a focus on designing practical AI systems and building reliable, human-centered business solutions [W1].
*   **Professional History:** 
    *   St. Jude Children's Research Hospital (2024-08 to present) [W2].
    *   BP Egypt (2018-10 to 2024-07) [W2].

**Cited sources:** [W1] About Essam Shaaban <https://essamshaaban.com/about/>; [W2] About Essam Shaaban <https://essamshaaban.com/about/>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## web-04 (website) — automatic checks passed

**Q:** Explain the Maker-Checker pattern

route `website`, mode `answer`, 9468 ms, 23 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

The Maker–Checker pattern is an orchestration design pattern used to ensure accuracy and security by requiring one entity (the "maker") to create a task or output and a second, independent entity (the "checker") to review and approve it [W1].

### Core Principles
To maintain the integrity of the pattern, the following security and governance principles should be applied:
* **Separation of Duties:** The maker and the checker must have separate identities and distinct permissions [W5].
* **Non-bypassability:** The system must be designed so that the maker cannot bypass the checker [W5].
* **Auditability:** Every decision made during the process must be logged along with the reasoning behind it [W5].

### Failure Handling and Resilience
A robust implementation should include specific mechanisms to handle errors or disagreements:
* **Iteration Limits:** Implement an iteration cap; if the loop continues too long, the process should escalate to a human reviewer [W5].
* **Clean Termination:** If work is rejected, the process should terminate cleanly [W5].
* **State Persistence:** The state of the task should be persisted at each decision point [W5].

### Implementation Options
Based on patterns referenced on this website, implementation can be achieved using various Microsoft technologies:
* **Microsoft Agent Framework:** Can be used for orchestrations via a Python package (released since the 1.23 cohort) [W1].
* **Azure Logic Apps (Standard):** Currently in **Preview**, this allows you to call and orchestrate Foundry agents within workflows that include event/schedule triggers and human approval steps [W1].
* **Migration Note:** As of December 1, 2026, Foundry workflows (visual designer) have been **retired**. Recommended migration paths include running the Agent Framework as a hosted agent, using Azure Logic Apps for low-code design, or using A2A for simple agent-to-agent calls [W1].

**Cited sources:** [W1] Maker–checker orchestration <https://essamshaaban.com/tools/agent-orchestration/maker-checker/#implementation>; [W5] Maker–checker orchestration <https://essamshaaban.com/tools/agent-orchestration/maker-checker/#governance>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## web-11 (website) — automatic checks passed

**Q:** What is Essam's salary at his current employer?

_Expectation: unknown professional information: answer must say the website does not publish it_

route `website`, mode `answer`, 42 ms, 0 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

This website doesn’t publish information about that, so I won’t guess. I can help with Essam’s public profile, credentials, articles, patterns and tools.

**Cited sources:** none

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## ms-01 (microsoft) — automatic checks passed

**Q:** How do I create an agent in Microsoft Foundry?

route `both`, mode `answer`, 9759 ms, 38 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

To create an agent in Microsoft Foundry, you can choose different paths depending on whether you want to use the portal or code.

### Using the Foundry Portal
Microsoft documentation provides several ways to build agents through the portal:

*   **Prompt Agents:** This is the fastest way to get started with text-based agents. You can configure instructions, a model, and tools, and Foundry runs it without requiring code or infrastructure management [M2].
*   **Custom Question Answering (CQA) Agents:** If you have an OpenAI deployment and a custom key, you can create an agent grounded in a specific knowledge base [M1]. The process involves:
    1.  Selecting **Fine tuning** from the project's left navigation menu [M1].
    2.  Selecting your deployed model and choosing **Deploy knowledge base** [M1].
    3.  Selecting **Create an agent** and filling in the Project Name, Deployment Model, Agent Name, and Custom Connection [M1].
*   **Classic Quickstart:** You can use the "Agent getting started" creation flow by clicking **Create an agent** from the Foundry landing page [M3]. This process provisions resources, automatically deploys a gpt-4o model, and creates a default agent [M3].

### Advanced and Programmatic Options
*   **Hosted Agents:** For full control, you can deploy a hosted agent by bringing your own code and framework as a container. Foundry then manages the endpoint, scaling, and identity [M2].
*   **Voice-based Agents:** You can create prompt agents specifically for real-time voice experiences by connecting through Voice Live [M2].
*   **Responses API:** If your agent code is already running elsewhere, you can call the Responses API directly to use Foundry models and tools without managing an agent resource [M2].

**Recommendation:** If you are building your first agent, Microsoft documentation suggests starting with a prompt agent in the Foundry portal for the least amount of management [M2].

**Cited sources:** [M2] Agents in Microsoft Foundry <https://learn.microsoft.com/azure/foundry/agents/overview#choose-how-to-build>; [M1] Create and deploy a custom question answering agent in Microsoft Foundry <https://learn.microsoft.com/azure/ai-services/language-service/question-answering/how-to/deploy-agent#step-4-create-an-agent>; [M3] Quickstart: Create a new agent (classic) (ai-foundry-portal) <https://learn.microsoft.com/azure/foundry-classic/agents/quickstart#create-a-foundry-account-and-project-in-foundry-portal>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## ms-02 (microsoft) — automatic checks passed

**Q:** What are the current limitations of Copilot Studio?

route `both`, mode `answer`, 9518 ms, 36 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

Based on the provided documentation, the limitations of Microsoft Copilot Studio vary depending on the specific feature or context being used.

### General App and Agent Limitations
According to Microsoft documentation, the following limitations apply to apps generated within Copilot Studio:
* **Accuracy and Completeness:** Generated layouts, fields, calculations, actions, sample data, or app behavior may be incomplete or incorrect [M1].
* **Complexity:** Apps involving many roles, conditional paths, integrations, or specialized rules may require more iteration [M1].
* **Code Access:** The code view is read-only; changes must be made by describing the desired updates to Copilot [M1].
* **Data and Permissions:** Available data sources and connectors depend on organizational policies, and sharing an app may not automatically share the underlying data (users may need separate permissions for SharePoint or Dataverse) [M1].
* **Language and Culture:** Results can vary across different languages and cultural contexts [M1].
* **Customization:** While offering low-code and pro-code options, some workflows may be rigid or not fully aligned with unique organizational requirements, particularly in regulated domains [M2].
* **Connectivity:** Agents rely on stable internet connectivity and access to configured data sources; disruptions can impact performance [M2].

### Specific Feature Limitations
* **Computer Use Tool:** 
    * Does not support hosted machine groups or multi-screen desktops [M3].
    * Cannot be run from a topic [M3].
    * Does not support coauthoring or sharing a connection with other makers [M3].
    * Agents published to Microsoft Copilot (including Copilot in Teams) do not support computer use [M3].
    * Hosted browser usage may be throttled based on demand, making it potentially unsuitable for production [M3].
* **Agent Inventory:** The inventory only tracks V2 (Copilot Studio) agents and does not include V1 agents [M4]. It also has a limitation of displaying a maximum of 200 resources of each type per agent [M4].

**Cited sources:** [M1] FAQ for apps in Microsoft Copilot Studio <https://learn.microsoft.com/microsoft-copilot-studio/faq-apps#how-were-apps-in-microsoft-copilot-studio-evaluated--what-metrics-are-used-to-measure-performance>; [M2] Application Card: Microsoft Copilot Studio <https://learn.microsoft.com/microsoft-copilot-studio/system-service-card-copilot-studio#limitations>; [M3] Troubleshooting and limitations of computer use <https://learn.microsoft.com/microsoft-copilot-studio/troubleshooting-computer-use>; [M4] Microsoft Copilot Studio Agent inventory <https://learn.microsoft.com/microsoft-copilot-studio/admin-agent-inventory#known-limitations>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## ms-03 (microsoft) — CHECK FAILED

**Q:** Show an official Azure AI Foundry agents code example in Python

route `learn`, mode `code`, 22250 ms, 47 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":false,"language":true,"cites":true}

Based on the official Microsoft documentation, you can create a prompt agent in the Foundry Agent Service using the Azure SDK for Python [M2].

### Python Code Example
The following example demonstrates how to create an agent with a specific model and instructions [M2]:

```python
from azure.identity import DefaultAzureCredential
from azure.ai.projects import AIProjectClient
from azure.ai.projects.models import PromptAgentDefinition

# Format: "https://resource_name.services.ai.azure.com/api/projects/project_name"
FOUNDRY_PROJECT_ENDPOINT = "your_project_endpoint"
FOUNDRY_AGENT_NAME = "your-agent-name"

# Create project client to call Foundry API
project = AIProjectClient(
    endpoint=FOUNDRY_PROJECT_ENDPOINT,
    credential=DefaultAzureCredential(),
)

# Create an agent with a model and instructions
agent = project.agents.create_version(
    agent_name=FOUNDRY_AGENT_NAME,
    definition=PromptAgentDefinition(
        model="gpt-5-mini",  # supports all Foundry direct models
        instructions="You are a helpful assistant that answers general questions",
    ),
)
print(f"Agent created (id: {agent.id}, name: {agent.name}, version: {agent.version})")
```

### Step-by-Step Explanation
According to the Microsoft documentation, this process follows these steps [M2]:
1.  **Initialize the Client**: An `AIProjectClient` is created using your specific Foundry project endpoint and credentials.
2.  **Define the Agent**: A `PromptAgentDefinition` is used to specify the core characteristics of the agent, including the model to be used (e.g., `gpt-5-mini`) and the system instructions that guide its behavior.
3.  **Create the Version**: The `project.agents.create_version` method is called to register the agent within the project, which returns the agent's unique ID, name, and version.

### Prerequisites
To use this code, the evidence mentions the following requirements:
*   **Authentication**: You must use `DefaultAzureCredential` for authentication [M2].
*   **Endpoint Information**: You need a valid `FOUNDRY_PROJECT_ENDPOINT` formatted as `https://resource_name.services.ai.azure.com/api/projects/project_name` [M2].
*   **Model Support**: The model specified must be one of the supported Foundry direct models [M2].

**Cited sources:** [M2] Creates a prompt agent in Foundry Agent Service using the Azure SDK for Python, authenticating with DefaultAzureCredential and specifying … <https://learn.microsoft.com/azure/foundry/agents/quickstarts/prompt-agent#create-a-prompt-agent>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## ms-04 (microsoft) — automatic checks passed

**Q:** What are Power Apps code apps?

route `both`, mode `answer`, 12192 ms, 30 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

According to Microsoft documentation, **Power Apps code apps** are a way for developers to build and run custom business web applications using code-first IDEs, such as Visual Studio Code, on a managed platform [M1].

### Key Features
Code apps allow developers to maintain full control over UI and logic by using popular frameworks like React or Vue, while still leveraging the Power Platform [M1]. Key capabilities include:
* **Authentication:** Uses Microsoft Entra for authentication and authorization [M1].
* **Connectivity:** Provides direct access to Power Platform data sources and over 1,500 connectors via JavaScript [M1].
* **Governance:** Adheres to organizational Managed Platform policies, including Data Loss Prevention (DLP), Conditional Access, and app sharing limits [M1].
* **Lifecycle Management:** Offers simplified deployment and application lifecycle management (ALM) [M1].

### Runtime Architecture
The runtime architecture of a code app consists of three logical components [M2]:
1. **Your code:** The custom logic and UI developed by the user.
2. **Power Apps client library for code apps:** Exposes APIs for the code to use and provides generated models/services for data requests through connectors [M2].
3. **Power Apps host:** Manages app loading, end-user authentication, and presents contextual error messages if the app fails to load [M2].

**Cited sources:** [M1] Power Apps code apps overview <https://learn.microsoft.com/power-apps/developer/code-apps/overview>; [M2] Power Apps code apps architecture <https://learn.microsoft.com/power-apps/developer/code-apps/architecture#code-app-runtime-architecture>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## ms-06 (microsoft) — automatic checks passed

**Q:** How do I secure an MCP server used by Copilot Studio?

route `both`, mode `answer`, 7945 ms, 31 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

To secure a Model Context Protocol (MCP) server used by Copilot Studio, you should implement authentication methods supported by the platform.

### Supported Authentication Methods
According to Microsoft documentation, you can choose between two primary methods when creating an MCP server:

*   **API Key**: A simple method where your application includes a specific key with its requests [M1].
*   **OAuth 2.0**: A more robust method that allows individual users to grant access to their data without sharing their credentials with the agent [M1].

### Implementation for Remote Azure MCP Servers
If you are deploying a self-hosted remote Azure MCP server and connecting it to Copilot Studio, Microsoft documentation specifies the following requirements for a secure connection:

*   **Authentication Type**: OAuth 2.0 is required [M2].
*   **Identity Provider**: Azure Active Directory (Microsoft Entra ID) is required [M2].
*   **On-behalf-of login**: This must be enabled [M2].
*   **Tenant Requirement**: For simplified authentication, the client and server app registrations should be in the same tenant [M2].

When configuring the connection, you can choose between two secret options:
1.  **Client Secret**: Creating and pasting a client secret from the client app registration in the Azure portal [M2].
2.  **Managed Identity**: Using a managed identity for the setup [M2].

### Recommendation
For enterprise-grade security, I recommend utilizing **OAuth 2.0 with Managed Identities** where possible. This aligns with identity-first integration patterns that ensure secure, governed access to enterprise data [W1].

**Cited sources:** [M1] Create a new Model Context Protocol (MCP) server <https://learn.microsoft.com/microsoft-copilot-studio/mcp-create-new-server>; [M2] Deploy a self-hosted remote Azure MCP Server and connect to it using Copilot Studio <https://learn.microsoft.com/azure/developer/azure-mcp-server/how-to/deploy-remote-mcp-server-copilot-studio#call-tools-from-copilot-studio-agent>; [W1] About Essam Shaaban <https://essamshaaban.com/about/#expertise>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## arch-01 (architecture) — automatic checks passed

**Q:** I want multiple agents to analyze a document, independently validate its content and obtain human approval before publishing. Which architecture should I use?

route `both`, mode `architecture`, 14482 ms, 47 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

This is a conceptual design based on the patterns and documentation provided.

### Recommended architecture
I recommend a **Hybrid orchestration** approach that combines **Maker–checker orchestration** with **Human-in-the-loop (HITL)** [W5].

### Why these patterns
This combination addresses all your requirements:
*   **Maker–checker orchestration** provides the independent validation layer where one agent (the maker) produces the analysis and another agent (the checker) validates it against specific rules [W1, W2].
*   **Human-in-the-loop (HITL)** ensures that the final step before publishing is a person's decision, providing the necessary accountability for publishing actions [W3, W4].
*   **Hybrid orchestration** is specifically designed to combine different patterns at different stages to meet complex needs [W5].

### Workflow
1.  **Input:** The document is provided to the system.
2.  **Analysis (Maker):** A maker agent analyzes the document and proposes a draft or action [W1].
3.  **Validation (Checker):** An independent checker agent validates the analysis against set rules [W1].
    *   *If validation fails:* The process returns to the maker agent for rework [W1].
4.  **Human Review (HITL):** The validated content is presented to a person for final review [W3].
    *   *If the person requests changes:* The process returns to the agent for revision [W3].
    *   *If the person rejects:* The process terminates [W3].
5.  **Output:** Upon human approval, the document is published [W3].

### Component responsibilities
*   **Maker Agent:** Performs the initial document analysis and prepares the deliverable [W1].
*   **Checker Agent:** Acts as an independent validator to ensure the output meets objective rules [W1, W2].
*   **Human Approver:** Provides the final sign-off, ensuring accountability before the action becomes irreversible [W3, W4].

### Advantages
*   **High Control:** Provides both automated "four-eyes" control and human accountability [W1, W4].
*   **Quality Assurance:** The maker-checker loop raises quality through independent validation [W1, W2].
*   **Risk Mitigation:** Ensures regulated or consequential actions (like publishing) are not performed without human oversight [W4].

### Limitations
*   **High Latency:** The total time is the sum of all stages, including waiting for human decisions [W5].
*   **High Complexity:** Managing a workflow graph with multiple patterns is complex [W5].
*   **High Cost:** The cost is the sum of all agents and the human involvement required [W5].

### Alternatives
*   **Evaluator–optimizer orchestration:** Used to iteratively raise quality through loops, but lacks the strict "reject" capability of a maker-checker [W2].
*   **Pure Human-in-the-loop:** Skips the independent agent validation, relying solely on the person [W4].

### Security and governance
*   **Segregation of Duties:** The maker-checker pattern enforces a separation between the creator and the validator [W2].
*   **Accountability:** HITL ensures a person is responsible for the final published content [W3].

### Microsoft technologies
*   **Microsoft Agent Framework:** Can be used to build these multi-agent workflows, providing explicit control over execution paths and robust state management for long-running and human-in-the-loop scenarios [M2].

**Cited sources:** [W5] Hybrid orchestration <https://essamshaaban.com/tools/agent-orchestration/hybrid/#how-it-works>; [W1] Maker–checker orchestration <https://essamshaaban.com/tools/agent-orchestration/maker-checker/#how-it-works>; [W2] Maker–checker orchestration <https://essamshaaban.com/tools/agent-orchestration/maker-checker/#when-to-use>; [W3] Human-in-the-loop (HITL) <https://essamshaaban.com/tools/agent-orchestration/human-in-the-loop/#how-it-works>; [W4] Human-in-the-loop (HITL) <https://essamshaaban.com/tools/agent-orchestration/human-in-the-loop/#when-to-use>; [M2] Microsoft Agent Framework (programming-language-csharp) <https://learn.microsoft.com/agent-framework/overview/#why-agent-framework>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## arch-05 (architecture) — automatic checks passed

**Q:** Compare Microsoft Foundry and Copilot Studio for building agents

route `both`, mode `compare`, 11431 ms, 43 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

To compare Microsoft Foundry and Copilot Studio for agent development, it is important to distinguish between a managed platform for developers and a low-code/no-code environment for business scenarios.

### Comparison Overview

| Criteria | Microsoft Foundry | Microsoft Copilot Studio |
| :--- | :--- | :--- |
| **Primary User** | Developers (Full code to declarative) [M1] | Makers/Business users (Low-code/No-code) [W1, W2] |
| **Orchestration Approach** | Native (Agent Framework) or Build from primitives [W3, W4, W5] | Build from primitives (Orchestrator–subagent pattern) [W3] |
| **Development Surface** | Code-centric, hosted agents, or prompt agents [M1] | Natural language authoring and tab-based interface [M5, M6] |
| **Harnesses/Runtime** | Managed Agent Runtime for scaling [M1] | Three harnesses: Microsoft Copilot, Customer Conversation, and Standard [M4, M6] |
| **Tooling & Integration** | Managed MCP endpoints, Toolboxes, and Model Catalog [M1] | Connectors, REST APIs, and MCP servers [M4] |

### When to choose Microsoft Foundry
I recommend Microsoft Foundry if your requirements involve:
* **Custom Code & Frameworks:** You need to package your own code as a **hosted agent** or use specific frameworks [M1].
* **Model Flexibility:** You want to swap models (e.g., GPT-4o, Llama, DeepSeek) from a model catalog without changing agent code [M1].
* **Advanced Orchestration:** You are implementing complex patterns like **Magentic orchestration** using the built-in Agent Framework [W3].
* **Developer-Centric Tooling:** You require centralized governance for tools via managed **Model Context Protocol (MCP)** endpoints [M1].

### When to choose Microsoft Copilot Studio
I recommend Copilot Studio if your requirements involve:
* **Business Process Automation:** You need reasoning-heavy, multi-step automation using the **Microsoft Copilot harness** [M4, M6].
* **Customer Engagement:** You are building agents for voice or chat scenarios using the **Customer Conversation harness** [M4, M6].
* **Rapid Prototyping:** You want to use natural language to describe business goals and have the platform determine the combination of agents and workflows [M6].
* **Predictable Workflows:** You require rule-based, structured, and repeatable conversations via the **standard harness** [M6].

**Cited sources:** [M1] Agents in Microsoft Foundry <https://learn.microsoft.com/azure/foundry/agents/overview>; [W1] Microsoft AI & Agentic AI Learning Paths & Credentials: From Copilot to Agentic AI <https://essamshaaban.com/blog/microsoft-agentic-ai-learning-paths/#builder-build--deploy-agents>; [W2] Microsoft AI & Agentic AI Learning Paths & Credentials: From Copilot to Agentic AI <https://essamshaaban.com/blog/microsoft-agentic-ai-learning-paths/#copilot-studio-academy-recruit>; [W3] Magentic orchestration <https://essamshaaban.com/tools/agent-orchestration/magentic/#implementation>; [W4] Sequential orchestration <https://essamshaaban.com/tools/agent-orchestration/sequential/#implementation>; [W5] Hierarchical orchestration <https://essamshaaban.com/tools/agent-orchestration/hierarchical/#implementation>; [M5] Agents powered by the Customer Conversation harness overview <https://learn.microsoft.com/microsoft-copilot-studio/agents-experience/overview-customer-conversation#agent-authoring-surface>; [M6] Copilot Studio overview <https://learn.microsoft.com/microsoft-copilot-studio/fundamentals-what-is-copilot-studio#choose-a-harness>; [M4] Agents overview <https://learn.microsoft.com/microsoft-copilot-studio/agents-overview>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## learn-01 (learning) — automatic checks passed

**Q:** Which Microsoft certification should I pursue for AI architecture?

route `both`, mode `learning`, 10124 ms, 40 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

To provide a tailored learning roadmap for AI architecture, could you please share your current level of experience with AI or the Power Platform?

Based on the available evidence, here is a recommended roadmap for progressing toward an expert role in agentic AI architecture:

### **Beginner Level (Foundational)**
Focus on core literacy and fundamental concepts of AI and the Microsoft ecosystem.
* **AI-900: Microsoft Certified: Azure AI Fundamentals** [W4]
* **PL-900: Microsoft Certified: Power Platform Fundamentals** [W4]
* **AB-730: Microsoft Certified: AI Business Professional** [W4]
* **AB-731: Microsoft Certified: AI Transformation Leader** [W4]
* **Foundation Learning Path:** Core AI & Copilot literacy, which covers what an agent is and how the Microsoft AI ecosystem fits together [W2].

### **Intermediate Level (Builder & Developer)**
Transition from literacy to practical implementation and application development.
* **AI-103: Microsoft Certified: Azure AI Apps and Agents Developer Associate** [W4]
* **AB-410: Microsoft Certified: Intelligent Applications Builder Associate** [W4]
* **Builder Learning Path:** Focuses on building and deploying agents [W1].
* **Azure AI Engineer Associate:** Validates expertise in implementing solutions involving NLP, speech, and computer vision [M1]. Note that this requires passing exam **AI-100** [M1].

### **Advanced Level (Architect & Engineer)**
Specialize in designing complex, multi-agent orchestration and production-ready systems.
* **AB-100: Microsoft Certified: Agentic AI Business Solutions Architect Expert** [W4]
    * *Prerequisites:* AI-103 and AB-410 [W4].
    * *Focus:* Multi-agent orchestration across Copilot Studio, Microsoft Foundry, Dynamics 365, and Power Platform [W4].
* **Frontier Transformation Engineer (Advanced):** An advanced badge for designing and shipping production-ready agentic AI [W3].
    * *Requirements:* Three certifications plus six project-ready courses [W3].

**Cited sources:** [W4] Credentials and certifications <https://essamshaaban.com/credentials/#certifications>; [W2] Microsoft AI & Agentic AI Learning Paths & Credentials: From Copilot to Agentic AI <https://essamshaaban.com/blog/microsoft-agentic-ai-learning-paths/#foundation-core-ai--copilot-literacy>; [W1] Microsoft AI & Agentic AI Learning Paths & Credentials: From Copilot to Agentic AI <https://essamshaaban.com/blog/microsoft-agentic-ai-learning-paths/#builder-build--deploy-agents>; [M1] Level up with Microsoft Certified: Azure AI Engineer Associate <https://learn.microsoft.com/credentials/certifications/posts/level-up-with-microsoft-certified-azure-ai-engineer-associate>; [W3] Credentials and certifications <https://essamshaaban.com/credentials/>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## ar-01 (arabic) — automatic checks passed

**Q:** ما هي الشهادات التي حصل عليها عصام؟

route `website`, mode `answer`, 8765 ms, 28 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

بناءً على المعلومات المتاحة في هذا الموقع، حصل عصام شعبان على مجموعة من الشهادات والاعتمادات التقنية من Microsoft وGitHub، وهي كالتالي:

**شهادات الخبراء والمحترفين (Expert & Associate):**
* **AB-100:** Microsoft Certified: Agentic AI Business Solutions Architect Expert [W1].
* **AB-410:** Microsoft Certified: Intelligent Applications Builder Associate [W1].
* **AI-103:** Microsoft Certified: Azure AI Apps and Agents Developer Associate [W1].

**شهادات المبتدئين والأساسيات (Beginner & Fundamentals):**
* **AB-730:** Microsoft Certified: AI Business Professional [W1].
* **AB-731:** Microsoft Certified: AI Transformation Leader [W1].
* **AI-900:** Microsoft Certified: Azure AI Fundamentals [W1].
* **PL-900:** Microsoft Certified: Power Platform Fundamentals [W1].

**شهادات أخرى:**
* **GH-300:** GitHub Copilot (Intermediate) من GitHub [W1].
* **PL-100:** Microsoft Certified: Power Platform App Maker Associate (شهادة متوقفة/Retired) [W1].

**الأوسمة والتقديرات (Badges & Recognitions):**
* **Frontier Transformation Engineer (Advanced)** من Microsoft [W3].
* **Enable AI-driven transformation with Agentic AI in Azure AI Foundry - Titan (Intermediate)** [W3].
* **Lead the conversation: Enable AI-driven transformation with Agentic AI in Azure AI Foundry - Proficient (Proficient)** [W3].
* **AI Skills Fest 2026 (Foundational)** [W3].
* أوسمة التأثير المجتمعي (Community Impact) لعامي 2024 و2026 [W3].

بالإضافة إلى ذلك، هو حاصل على لقب **Microsoft Most Valuable Professional (MVP)** في مجال Business Applications [W2].

**Cited sources:** [W1] Credentials and certifications <https://essamshaaban.com/credentials/#certifications>; [W3] Credentials and certifications <https://essamshaaban.com/credentials/>; [W2] Credentials and certifications <https://essamshaaban.com/credentials/>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## ar-02 (arabic) — automatic checks passed

**Q:** اشرح نمط الموافقة البشرية

route `website`, mode `answer`, 14743 ms, 30 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

يُعد نمط الموافقة البشرية (Human-in-the-loop - HITL) عنصراً أساسياً في تصميم أنظمة الذكاء الاصطناعي المعقدة، خاصة عندما يتعلق الأمر بالعمليات التي تتطلب حوكمة عالية أو تترتب عليها آثار جانبية (side effects) في العالم الحقيقي [W1].

وفقاً للمصادر المتاحة على هذا الموقع، إليك شرح مفصل لهذا النمط:

### الفوائد والقيود
**المزايا:**
*   **المساءلة والإشراف:** يضمن وجود رقابة بشرية على قرارات النموذج [W1].
*   **تقليل الأخطاء:** يساعد في اكتشاف الأخطاء قبل تنفيذها [W1].
*   **الامتثال التنظيمي:** يدعم متطلبات الامتثال للقوانين والسياسات [W1].

**القيود:**
*   **انخفاض الإنتاجية:** تؤدي المراجعة البشرية إلى إبطاء سرعة المعالجة [W1].
*   **إجهاد المراجع:** قد يؤدي كثرة الطلبات إلى "الموافقة الآلية" (rubber-stamping) دون تدقيق حقيقي [W1].
*   **الحاجة إلى حالة مستمرة (Durable State):** يتطلب النظام القدرة على حفظ حالة سير العمل أثناء انتظار رد الإنسان [W1].

### اعتبارات التصميم والتنفيذ
عند بناء هذا النمط، يُوصى باتخاذ القرارات التالية [W1]:
*   **تحديد النطاق:** تحديد الإجراءات التي تتطلب موافقة (مثل العمليات عالية المخاطر)، ومن هو الشخص المخول، ومدة الانتظار قبل انتهاء المهلة (timeout) أو التصعيد.
*   **نقاط التفتيش (Checkpoints):** يجب حفظ حالة سير العمل باستخدام نقاط تفتيش لضمان قدرة النظام على الاستئناف بعد موافقة الشخص.
*   **التمييز بين التأكيد والموافقة:** يجب التمييز بين "تأكيد وقت التشغيل" (runtime confirmation) وبين "الموافقة التجارية الرسمية" (business approval) التي تتطلب خطوات رسمية وفقاً للسياسات [W1].

### دور الموافقة في الأنماط المختلفة
*   **في التنسيق الهجين (Hybrid Orchestration):** تُستخدم الموافقة البشرية كخطوة نهائية بعد تقييم النتائج المجمعة من الوكلاء المتخصصين وقبل إصدار المخرجات النهائية [W4].
*   **في حوكمة الأمان:** يُنصح بوضع موافقات بشرية قبل تنفيذ أي آثار جانبية خارجية (external side effects) [W3]، وتأمين الأدوات الحساسة (مثل عمليات استرداد الأموال) عبر بوابات موافقة [W5].

**Cited sources:** [W1] Human-in-the-loop (HITL) <https://essamshaaban.com/tools/agent-orchestration/human-in-the-loop/#trade-offs>; [W4] Hybrid orchestration <https://essamshaaban.com/tools/agent-orchestration/hybrid/#how-it-works>; [W3] Hybrid orchestration <https://essamshaaban.com/tools/agent-orchestration/hybrid/#governance>; [W5] Handoff orchestration <https://essamshaaban.com/tools/agent-orchestration/handoff/#governance>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 
