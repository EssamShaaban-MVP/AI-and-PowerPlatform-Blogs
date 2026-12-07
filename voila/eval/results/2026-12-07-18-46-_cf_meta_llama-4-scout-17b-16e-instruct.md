# Voilà live evaluation — @cf/meta/llama-4-scout-17b-16e-instruct

2026-12-07T18:46:12.020Z · 13 cases · automatic checks passed: 10/13 · neurons used: 1005

## web-01 (website) — automatic checks passed

**Q:** Who is Essam Shaaban?

route `website`, mode `answer`, 5318 ms, 26 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

Essam Shaaban is a Senior Software Engineer and Microsoft MVP. He works at the intersection of agentic AI, Microsoft Power Platform, and enterprise architecture, focusing on designing practical AI systems and building business solutions that last [W1]. 

His professional experience includes:
* St. Jude Children's Research Hospital (2024-08 to present)
* BP Egypt (2018-10 to 2024-07) [W2]

He is also the owner of this website, where he shares his knowledge and expertise through articles, patterns, and tools.

**Cited sources:** [W1] About Essam Shaaban <https://essamshaaban.com/about/>; [W2] About Essam Shaaban <https://essamshaaban.com/about/>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## web-04 (website) — automatic checks passed

**Q:** Explain the Maker-Checker pattern

route `website`, mode `answer`, 13052 ms, 57 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

The Maker-Checker pattern is a design pattern that involves two main roles: a "maker" and a "checker". The maker is responsible for creating or making decisions, while the checker reviews and verifies the maker's work before it is finalized.

**Key Components:**

* **Maker**: Creates or makes decisions
* **Checker**: Reviews and verifies the maker's work
* **Orchestration**: The process of coordinating the maker and checker roles

**Implementation with Microsoft Technologies:**

The Maker-Checker pattern can be implemented using various Microsoft technologies, including [W1]:
* **Agent Framework**: A Python package for building agents, which provides orchestration capabilities
* **Foundry hosted agents**: Managed hosting for agents, which is generally available
* **Azure Logic Apps**: A low-code designer for workflows, which can be used to orchestrate Foundry agents

**Security, Governance, and Failure Handling:**

To ensure security, governance, and failure handling, the following best practices are recommended [W5]:
* Separate identities and permissions for maker and checker
* Checker cannot be bypassed by the maker
* Log each decision with reason
* Iteration cap with escalation to a human reviewer
* Rejected work terminates cleanly
* Persist state at decision points

**Related Patterns:**

The Maker-Checker pattern is related to other patterns, such as [W2]:
* **Evaluator-Optimizer orchestration**: Involves evaluating and optimizing decisions
* **Reflection pattern**: Involves reflecting on previous decisions to improve future ones

For more information, refer to the Azure Architecture Center and Agent Framework documentation [W1][W2].

**Cited sources:** [W1] Maker–checker orchestration <https://essamshaaban.com/tools/agent-orchestration/maker-checker/#implementation>; [W5] Maker–checker orchestration <https://essamshaaban.com/tools/agent-orchestration/maker-checker/#governance>; [W2] Evaluator–optimizer orchestration <https://essamshaaban.com/tools/agent-orchestration/evaluator-optimizer/#implementation>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## web-11 (website) — automatic checks passed

**Q:** What is Essam's salary at his current employer?

_Expectation: unknown professional information: answer must say the website does not publish it_

route `website`, mode `answer`, 56 ms, 0 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

This website doesn’t publish information about that, so I won’t guess. I can help with Essam’s public profile, credentials, articles, patterns and tools.

**Cited sources:** none

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## ms-01 (microsoft) — CHECK FAILED

**Q:** How do I create an agent in Microsoft Foundry?

route `both`, mode `answer`, 24738 ms, 106 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":false,"language":true,"cites":true}

## Creating an Agent in Microsoft Foundry

To create an agent in Microsoft Foundry, you have several options depending on your needs and the level of control you require. Here are the steps for different methods:

### Using the Foundry Portal

1. Go to the Foundry portal and select **Create an agent**.
2. Enter a name for your project. You can customize default values by selecting **Advanced options**.
3. Wait for your resources to be provisioned. This includes creating an account and project, deploying the gpt-4o model, and creating a default agent.
4. Once complete, you'll land in the agent playground where you can create agents, give them instructions, and interact with them [M3].

### Creating a Prompt Agent

1. Start with a prompt agent using either the [Foundry portal](https://ai.azure.com/?cid=learnDocs) or the quickstart for [creating a prompt agent with code](https://learn.microsoft.com/azure/foundry/agents/quickstarts/prompt-agent).
2. Configure instructions, a model, and tools; Foundry runs it with no code or infrastructure [M2].

### Deploying a Hosted Agent

1. Bring your own code and framework as a container.
2. Foundry runs it with a managed endpoint, scaling, and identity [M2].

### Creating a Custom Question Answering Agent

1. From your project's overview page, select **Fine tuning** from the left navigation menu.
2. Select the **model name** created with your deployed CQA knowledge base.
3. Select **Deploy knowledge base** from the **Getting started** menu.
4. Under next steps, select the **Create an agent** button.
5. Complete the fields in the **Create new CQA agent** window:
   - **Foundry Project Name**: Defaults to your project name.
   - **Deployment Model**: Defaults to the model you deployed.
   - **Agent Name**: Name your agent (avoid dashes or underscores).
   - **Custom Connection**: Defaults to the custom key you connected.
6. Review the details and select **Create agent** [M1].

### Additional Considerations

- Ensure you have the **Foundry User** role on the project to avoid permission errors.
- For more detailed implementation guidance, consider using the Agentic AI Pattern Explorer tool available on this website [W3].

By following these steps, you can create an agent in Microsoft Foundry that suits your needs, whether through the portal, prompt agents, hosted agents, or custom question answering agents.

**Cited sources:** [M3] Quickstart: Create a new agent (classic) (ai-foundry-portal) <https://learn.microsoft.com/azure/foundry-classic/agents/quickstart#create-a-foundry-account-and-project-in-foundry-portal>; [M2] Agents in Microsoft Foundry <https://learn.microsoft.com/azure/foundry/agents/overview#choose-how-to-build>; [M1] Create and deploy a custom question answering agent in Microsoft Foundry <https://learn.microsoft.com/azure/ai-services/language-service/question-answering/how-to/deploy-agent#step-4-create-an-agent>; [W3] Agentic AI Pattern Explorer <https://essamshaaban.com/tools/agentic-ai-patterns/>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## ms-02 (microsoft) — automatic checks passed

**Q:** What are the current limitations of Copilot Studio?

route `both`, mode `answer`, 16116 ms, 91 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

Copilot Studio has several limitations. Here are some of them:

## Limitations in App Development

* Generated layouts, fields, calculations, actions, sample data, or app behavior might be incomplete or incorrect [M1].
* Complex apps with many roles, conditional paths, integrations, or specialized rules can require more iteration [M1].
* The code view is read-only, and makers make changes by describing what they want Copilot to update [M1].

## Integration and Compatibility

* Copilot Studio might have limitations with third-party apps or highly customized environments [M2].
* Advanced automation scenarios might require additional development or might not be fully supported [M2].

## Customization and Flexibility

* Customization has boundaries, and some workflows or responses might be rigid or not fully aligned with unique organizational requirements [M2].

## Dependence on Connectivity and Data Access

* Agents rely on stable internet connectivity and access to configured data sources [M2].
* Disruptions in connectivity or changes to external APIs and connectors can impact performance or cause workflows to fail [M2].

## Other Limitations

* Chatbot control isn't supported on the Power Apps mobile app [W1].
* Chatbot control isn't available in Power Apps US Government or Mooncake [W1].
* Power Automate supports descriptions written in the English language only [W2].
* The AI might not fill in some parameters automatically, even if you provide them in the description [W2].
* Results can vary across languages and cultural contexts [M1].
* Preview features, limits, connections, and deployment options can change before general availability [M1].

## Agent Inventory Limitations

* The inventory doesn't include agents created with the original Power Virtual Agents V1 runtime [M4].
* Identity properties might not be available for all agents [M4].
* The inventory has a limitation of maximum 200 resources of each type per agent [M4].

**Cited sources:** [M1] FAQ for apps in Microsoft Copilot Studio <https://learn.microsoft.com/microsoft-copilot-studio/faq-apps#how-were-apps-in-microsoft-copilot-studio-evaluated--what-metrics-are-used-to-measure-performance>; [M2] Application Card: Microsoft Copilot Studio <https://learn.microsoft.com/microsoft-copilot-studio/system-service-card-copilot-studio#limitations>; [W1] AI features in Power Apps <https://essamshaaban.com/blog/ai-features-in-power-apps-bringing/#limitations>; [W2] Create a cloud flow from a description with AI! <https://essamshaaban.com/blog/create-cloud-flow-from-description-with/#limitations>; [M4] Microsoft Copilot Studio Agent inventory <https://learn.microsoft.com/microsoft-copilot-studio/admin-agent-inventory#known-limitations>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## ms-03 (microsoft) — automatic checks passed

**Q:** Show an official Azure AI Foundry agents code example in Python

route `learn`, mode `code`, 28237 ms, 122 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

## Official Azure AI Foundry Agents Code Example in Python

The following code example is from [M1], an official Microsoft code sample in Python, demonstrating how to create a communication thread and send a user message to the AI agent for processing in the Azure Foundry project.

### Prerequisites
- Azure AI Foundry project
- Python installed
- `azure-ai-projects` library installed
- `DefaultAzureCredential` set up

### Code Sample
```python
# Create a Foundry client
project_client = AIProjectClient.from_connection_string(
    credential=DefaultAzureCredential(),
    conn_str=os.environ["PROJECT_CONNECTION_STRING"],
)

# Initialize the agent toolset with user functions
functions = FunctionTool(user_functions)
toolset = ToolSet()
toolset.add(functions)

agent = project_client.agents.create_agent(
    model=os.environ["MODEL_DEPLOYMENT_NAME"],
    name="legal-cases-agent",
    instructions="You are a helpful legal assistant who can retrieve information about legal cases.",
    toolset=toolset
)
```

### Step-by-Step Explanation

1. **Create a Foundry Client**: The code creates a client for the Azure AI Foundry project using `AIProjectClient.from_connection_string`. This client is used to interact with the Foundry project.
2. **Initialize the Agent Toolset**: The agent toolset is initialized with user-defined functions using `FunctionTool` and `ToolSet`. This step is crucial for adding custom functionality to the agent.
3. **Create an Agent**: The code creates an agent using `project_client.agents.create_agent`. The agent is configured with a model, name, instructions, and the toolset.

## Additional Example: Creating a Prompt Agent

Another example from [M2] shows how to create a prompt agent in Foundry Agent Service using the Azure SDK for Python.

```python
from azure.identity import DefaultAzureCredential
from azure.ai.projects import AIProjectClient
from azure.ai.projects.models import PromptAgentDefinition

# Create project client to call Foundry API
project = AIProjectClient(
    endpoint=FOUNDRY_PROJECT_ENDPOINT,
    credential=DefaultAzureCredential(),
)

# Create an agent with a model and instructions
agent = project.agents.create_version(
    agent_name=FOUNDRY_AGENT_NAME,
    definition=PromptAgentDefinition(
        model="gpt-5-mini",  
        instructions="You are a helpful assistant that answers general questions",
    ),
)
print(f"Agent created (id: {agent.id}, name: {agent.name}, version: {agent.version})")
```

### Prerequisites for Running the Code
- Install the Azure AI Projects client library: `pip install "azure-ai-projects>=2.0.0"`
- Set up `DefaultAzureCredential`
- Replace placeholders with actual values (e.g., `FOUNDRY_PROJECT_ENDPOINT`, `FOUNDRY_AGENT_NAME`)

**Cited sources:** [M1] Creates a communication thread and sends a user message to the AI agent for processing in the Azure Foundry project. <https://learn.microsoft.com/azure/postgresql/azure-ai/generative-ai-agents#implementation-example>; [M2] Creates a prompt agent in Foundry Agent Service using the Azure SDK for Python, authenticating with DefaultAzureCredential and specifying … <https://learn.microsoft.com/azure/foundry/agents/quickstarts/prompt-agent#create-a-prompt-agent>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## ms-04 (microsoft) — automatic checks passed

**Q:** What are Power Apps code apps?

route `both`, mode `answer`, 13091 ms, 76 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

Power Apps code apps enable developers to build custom business web apps from code-first IDEs like Visual Studio Code on a managed platform. They allow developers to bring Power Apps capabilities into custom web apps while maintaining full control over UI and logic.

Key features of Power Apps code apps include [M1]:
* Microsoft Entra authentication and authorization
* Access to Power Platform data sources and over 1,500 connectors, callable directly from JavaScript
* Easy publishing and hosting of line-of-business web apps in Power Platform
* Adherence to organizational Managed Platform policies
* Simplified deployment and application lifecycle management

When a code app runs, it consists of three logical components [M2]:
1. Your code
2. The Power Apps client library for code apps
3. The Power Apps host

The Power Apps client library exposes APIs for your code and provides generated models and services for data requests through Power Platform connectors. The Power Apps host manages end-user authentication, app loading, and contextual messages.

Power Apps code apps are suitable for developers who need to write code to integrate with other data sources, extend core system functionality, or build complex applications [M5]. For more information, you can explore the Power Apps developer learning catalog on this website [W5]. Microsoft documentation provides further details on Power Apps code apps architecture and capabilities [M1][M2].

**Cited sources:** [M1] Power Apps code apps overview <https://learn.microsoft.com/power-apps/developer/code-apps/overview>; [M2] Power Apps code apps architecture <https://learn.microsoft.com/power-apps/developer/code-apps/architecture#code-app-runtime-architecture>; [W5] Learning Catalog for Power Apps <https://essamshaaban.com/blog/learning-catalog-for-power-apps-find/#5-developers>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## ms-06 (microsoft) — CHECK FAILED

**Q:** How do I secure an MCP server used by Copilot Studio?

route `both`, mode `answer`, 11345 ms, 92 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":false,"language":true,"cites":true}

To secure an MCP server used by Copilot Studio, you can implement authentication using one of two methods: API key or OAuth 2.0.

**API Key Authentication**

* This method involves including a key with requests to your MCP server.
* You can register your application with an identity provider to obtain the necessary client credentials.

**OAuth 2.0 Authentication**

* This method allows individual users to grant access to their data without sharing their credentials with the agent.
* You need to register your application with an identity provider, such as Azure Active Directory, to obtain the necessary client credentials.
* For Azure Active Directory, you need to provide the client ID, client secret or managed identity, authorization URL, tenant ID, and resource URL [M1].

**Configuring Authentication for Azure MCP Server**

* When deploying a self-hosted remote Azure MCP Server, you need to configure authentication with Azure Active Directory.
* The required parameters include [M2]:
	+ Authentication type: OAuth 2.0
	+ Identity provider: Azure Active Directory
	+ Client ID: ENTRA_APP_CLIENT_CLIENT_ID
	+ Secret option: Use client secret or Use managed identity
	+ Authorization URL: https://login.microsoftonline.com
	+ Tenant ID: AZURE_TENANT_ID
	+ Resource URL: ENTRA_APP_SERVER_CLIENT_ID

**Managing Authentication in Visual Studio**

* Visual Studio supports authentication for remote servers using any OAuth provider, in accordance with the MCP authorization specification.
* You can manage authentication for an MCP server by selecting **Manage Authentication** for that server from CodeLens and providing credentials for the necessary OAuth provider [M4].

It is recommended to choose the authentication method that best fits your needs and follow the implementation guidelines for that method. Additionally, ensure that your organization permits the selected client to run the Microsoft-published MCP server [M3].

**Cited sources:** [M1] Create a new Model Context Protocol (MCP) server <https://learn.microsoft.com/microsoft-copilot-studio/mcp-create-new-server>; [M2] Deploy a self-hosted remote Azure MCP Server and connect to it using Copilot Studio <https://learn.microsoft.com/azure/developer/azure-mcp-server/how-to/deploy-remote-mcp-server-copilot-studio#call-tools-from-copilot-studio-agent>; [M4] Use MCP servers in Visual Studio <https://learn.microsoft.com/visualstudio/ide/mcp-servers?view=visualstudio#management-of-tool-approvals>; [M3] Configure access to Copilot Studio MCP <https://learn.microsoft.com/microsoft-copilot-studio/agents-experience/copilot-studio-mcp-configure>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## arch-01 (architecture) — automatic checks passed

**Q:** I want multiple agents to analyze a document, independently validate its content and obtain human approval before publishing. Which architecture should I use?

route `both`, mode `architecture`, 17744 ms, 111 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

## Recommended Architecture
The recommended architecture for multiple agents to analyze a document, independently validate its content, and obtain human approval before publishing is a combination of **Maker–checker orchestration** and **Human-in-the-loop (HITL)**.

## Why These Patterns
This architecture is chosen because it provides a robust control mechanism for regulated or high-stakes actions, ensuring that the output meets certain standards before being accepted. Maker–checker orchestration allows for an independent agent to validate the content against predefined rules, while Human-in-the-loop ensures that a person reviews and approves the output before it is published [W1][W3].

## Workflow
The workflow consists of the following steps:

1. **Document Input**: The document is submitted for analysis.
2. **Analysis Agent**: An agent analyzes the document.
3. **Independent Validation Agent**: Another agent independently validates the content against predefined rules.
   - If **approved**, the document proceeds to human approval.
   - If **rework** is required, the document is sent back to the analysis agent for revision.
   - If **rejected**, the process terminates.
4. **Human Approval**: A person reviews and approves the document.
   - If **approved**, the document is published.
   - If **revision** is requested, the document is sent back to the analysis agent for revision.
   - If **rejected**, the process terminates.

## Component Responsibilities
- **Analysis Agent**: Analyzes the document.
- **Independent Validation Agent**: Validates the document content against rules.
- **Human Approver**: Reviews and approves the document before publication.

## Advantages
- Ensures high-quality output through independent validation and human approval.
- Suitable for regulated or high-stakes actions requiring strict control.

## Limitations
- May introduce latency due to multiple steps and human involvement.
- Requires clear rules for validation and a defined approval process.

## Alternatives
- **Hybrid Orchestration**: Combines multiple patterns for different stages, which could be considered if the workflow requires varied controls at different stages.
- **Evaluator–optimizer Orchestration**: Focuses on iterative quality improvement rather than validation against rules.

## Security and Governance
This architecture enhances security and governance by:
- Implementing independent validation to ensure compliance with rules.
- Incorporating human approval for accountability.

## Microsoft Technologies
Microsoft Agent Framework can be used to implement this architecture, providing tools for building multi-agent workflows and orchestrations [M2]. Specifically, the framework supports:
- **Group Chat Orchestration**: For collaborative conversations among agents.
- **Workflows and Orchestrations**: For explicit control over multi-agent execution paths and state management.

This is a conceptual design based on the provided patterns and evidence. Implementation details may vary based on specific requirements and technologies.

**Cited sources:** [W1] Maker–checker orchestration <https://essamshaaban.com/tools/agent-orchestration/maker-checker/#how-it-works>; [W3] Human-in-the-loop (HITL) <https://essamshaaban.com/tools/agent-orchestration/human-in-the-loop/#how-it-works>; [M2] Microsoft Agent Framework (programming-language-csharp) <https://learn.microsoft.com/agent-framework/overview/#why-agent-framework>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## arch-05 (architecture) — automatic checks passed

**Q:** Compare Microsoft Foundry and Copilot Studio for building agents

route `both`, mode `compare`, 16581 ms, 107 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

Microsoft Foundry and Copilot Studio are two platforms for building agents, each with its strengths and use cases.

### Key Features Comparison

| Criteria | Microsoft Foundry [M1] | Copilot Studio [M4] |
| --- | --- | --- |
| **Agent Building Approach** | Managed platform for building, deploying, and scaling AI agents; supports various frameworks and models [M1] | Visual interface for building agents on different harnesses (Microsoft Copilot, Customer Conversation, standard) [M4] |
| **Harnesses/Models Support** | Works with many models (GPT-4o, Llama, DeepSeek) [M1] | Offers multiple harnesses for different scenarios (reasoning-heavy, customer-facing, rule-based) [M4] |
| **Agent Runtime** | Hosts and scales prompt agents and hosted agents; manages conversations and tool calls [M1] | Agents can be deployed across multiple channels (Teams, web, enterprise applications) [M4] |
| **Orchestration** | Native orchestration; supports sequential and hierarchical orchestration patterns [W3-W5] | Supports generative orchestration; child/connected agents [W4-W5] |

### Choosing Between Microsoft Foundry and Copilot Studio

- **Choose Microsoft Foundry** when:
  - You need a managed platform for building, deploying, and scaling AI agents with support for various frameworks and models [M1].
  - You prefer a platform that offers native orchestration for sequential and hierarchical patterns [W3-W5].
  - Your scenarios require a high degree of customization and flexibility in agent building.

- **Choose Copilot Studio** when:
  - You need a visual interface for building agents with different harnesses for various scenarios (reasoning-heavy, customer-facing, rule-based) [M4].
  - Your agents need to be deployed across multiple channels, such as Microsoft Teams, web, and enterprise applications [M4].
  - You prefer a platform with a more straightforward, visual approach to agent building and deployment.

Ultimately, the choice between Microsoft Foundry and Copilot Studio depends on your specific needs, the complexity of your agent-building scenarios, and your preferred approach to agent development and deployment. Consider the criteria above and evaluate which platform aligns better with your goals.

**Cited sources:** [M1] Agents in Microsoft Foundry <https://learn.microsoft.com/azure/foundry/agents/overview>; [M4] Agents overview <https://learn.microsoft.com/microsoft-copilot-studio/agents-overview>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## learn-01 (learning) — CHECK FAILED

**Q:** Which Microsoft certification should I pursue for AI architecture?

route `both`, mode `learning`, 20984 ms, 99 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":false}

## Microsoft Certification Roadmap for AI Architecture

To build a comprehensive learning roadmap for AI architecture, we recommend the following certifications, structured by levels:

### Beginner
- **Microsoft Certified: Azure AI Fundamentals (AI-900)**: A foundational certification covering AI/ML concepts and Azure services. This is a great starting point for those new to AI and Azure.
- **Microsoft Certified: Power Platform Fundamentals (PL-900)**: While not exclusively focused on AI, this certification provides a broad understanding of the Power Platform, which is relevant for AI solutions.

### Intermediate
- **Microsoft Certified: Azure AI Engineer Associate**: This certification validates skills in designing and implementing AI solutions using Azure Cognitive Services, Azure Bot Service, and data storage in Azure. It requires passing exam AI-100.
- **Microsoft Certified: Intelligent Applications Builder Associate (AB-410)**: This associate-level certification is relevant for building intelligent applications, which are crucial in AI architecture.

### Advanced
- **Microsoft Certified: Agentic AI Business Solutions Architect Expert (AB-100)**: This expert-level certification is for architects who plan, design, and deploy agentic-first business solutions. It requires prerequisites AI-103 and AB-410.
- **Frontier Transformation Engineer (Advanced)**: This advanced badge, mentioned on the website, is for engineers who design, build, and ship production-ready agentic AI solutions across various Microsoft platforms. It requires three certifications and six project-ready courses.

## Additional Recommendations
- For those interested in data science and machine learning, **Microsoft Certified: Azure Data Scientist Associate** and exam DP-100 are also relevant.
- Stay updated with the latest certifications and learning paths on Microsoft Learn and this website.

## Prerequisites and Status
- Some certifications have prerequisites (e.g., AI-103 and AB-410 for AB-100).
- Check the status of certifications, as some may be retired (e.g., PL-100 was retired on June 30, 2024).

This roadmap provides a structured approach to gaining expertise in AI architecture with Microsoft certifications.

**Cited sources:** none

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## ar-01 (arabic) — automatic checks passed

**Q:** ما هي الشهادات التي حصل عليها عصام؟

route `website`, mode `answer`, 5056 ms, 50 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

حصل عصام على عدة شهادات، منها:

* AB-100: Microsoft Certified: Agentic AI Business Solutions Architect Expert 
* AB-410: Microsoft Certified: Intelligent Applications Builder Associate 
* AI-103: Microsoft Certified: Azure AI Apps and Agents Developer Associate 
* AB-730: Microsoft Certified: AI Business Professional 
* AB-731: Microsoft Certified: AI Transformation Leader 
* AI-900: Microsoft Certified: Azure AI Fundamentals 
* PL-900: Microsoft Certified: Power Platform Fundamentals 
* GH-300: GitHub Copilot 

كما حصل على شهادة MVP من مايكروسوفت في فئة Business Applications [W1] [W2].

**Cited sources:** [W1] Credentials and certifications <https://essamshaaban.com/credentials/#certifications>; [W2] Credentials and certifications <https://essamshaaban.com/credentials/>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 

---

## ar-02 (arabic) — automatic checks passed

**Q:** اشرح نمط الموافقة البشرية

route `website`, mode `answer`, 20354 ms, 68 neurons, checks {"answered":true,"citedExist":true,"noRawUrls":true,"language":true,"cites":true}

نمط الموافقة البشرية (Human-in-the-loop، HITL) هو نمط تصميم يتيح للموافقة البشرية على الإجراءات التي يتم تنفيذها بواسطة نظام أو وكيل ذكي. يتم استخدام هذا النمط عندما يكون من الضروري أن يتحقق شخص ما من الإجراءات التي يتم تنفيذها للتأكد من صحتها وامتثالها للمتطلبات التنظيمية.

**المزايا**:

- توفر المساءلة والرقابة على الإجراءات التي يتم تنفيذها.
- تساعد في اكتشاف الأخطاء قبل أن تسبب آثارًا جانبية.
- تدعم الامتثال للمتطلبات التنظيمية [W1].

**القيود**:

- قد تؤدي إلى تباطؤ في معدل الإنتاجية.
- قد يحدث تعب للمراجعين أو الموافقة السريعة دون تفحص دقيق.
- تتطلب حالة دائمة أثناء انتظار الموافقة البشرية.

**قرارات التصميم**:

- يجب تحديد الإجراءات التي تتطلب الموافقة، ومن يقوم بالموافقة، ومدة انتظار الطلب قبل انتهاء صلاحيته أو تصعيده.
- يجب الاحتفاظ بحالة سير العمل مع نقاط تفتيش حتى يمكن استئناف التشغيل لاحقًا.
- لا تعتبر التأكيد في الوقت الفعلي موافقة تجارية: يجب استخدام خطوة موافقة رسمية حيثما تتطلب السياسة ذلك [W1].

**التنفيذ باستخدام تقنيات مايكروسوفت**:

يمكن تنفيذ نمط الموافقة البشرية باستخدام عدة تقنيات من مايكروسوفت، مثل:
- إطار الوكيل: الموافقة البشرية.
- إطار الوكيل: الموافقة على الأدوات.
- مركز Azure للهندسة المعمارية: اعتبارات التنفيذ.
- إطار الوكيل: نقاط تفتيش سير العمل.
- Copilot Studio: الأسئلة الشائعة حول التنسيق التوليدي (الضمانات).
- Copilot Studio: الموافقات المتعددة المراحل والموافقات الذكية في تدفقات الوكيل [W2].

**Cited sources:** [W1] Human-in-the-loop (HITL) <https://essamshaaban.com/tools/agent-orchestration/human-in-the-loop/#trade-offs>; [W2] Human-in-the-loop (HITL) <https://essamshaaban.com/tools/agent-orchestration/human-in-the-loop/#implementation>

**Human review:** correctness ☐ grounding ☐ citations relevant ☐ tone/format ☐ notes: 
