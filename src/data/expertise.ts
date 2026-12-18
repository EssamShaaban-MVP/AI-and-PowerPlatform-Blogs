// Expertise areas and technology list — shared by the Home preview and the Expertise page.
// Logos are official product icons from Microsoft's Azure, Power Platform and Entra icon sets,
// plus the Model Context Protocol mark. Files live in public/logos/.
export const tech: [string, string][] = [
  ['Power Platform', 'power-platform'], ['Power Apps', 'power-apps'], ['Power Automate', 'power-automate'], ['Dataverse', 'dataverse'],
  ['Copilot Studio', 'copilot-studio'], ['Microsoft Foundry', 'foundry'], ['Azure', 'azure'], ['Microsoft Entra ID', 'entra-id'],
  ['Logic Apps', 'logic-apps'], ['Azure Functions', 'azure-functions'], ['Databricks', 'databricks'], ['MCP', 'mcp'],
];
// "Tools of experience" on the About page: two moving rows of the tools I work with, in this order, each with a short
// line on what it is. Every icon is an official mark, never a stand-in glyph:
//   - tech-icons/…: Microsoft's published icon packs (Power Platform, Fabric for Power BI, Azure, Entra) and GitHub's
//     Primer Octicons (the GitHub Copilot mark), recorded with their source and checksum in src/data/tech-icons.json;
//   - logos/azure.svg and logos/databricks.svg: the product marks;
//   - logos/mcp.svg: the Model Context Protocol project's own logo (modelcontextprotocol/modelcontextprotocol, docs/logo);
//   - logos/agent-framework.png: Microsoft Agent Framework's package icon (microsoft/agent-framework, dotnet/nuget/icon.png);
//   - logos/sharepoint.svg: the SharePoint product icon from Microsoft's Fluent UI brand icons (res-1.cdn.office.net,
//     assets/brand-icons/product/svg/sharepoint_48x1.svg);
//   - logos/figma.svg: Figma's own full-colour icon (figma/mcp-server-guide).
// A path with a folder (and its extension, if not .svg) is served from public/; a bare name is public/logos/<name>.svg.
export const tools: [name: string, icon: string, what: string][] = [
  ['Power Platform', 'tech-icons/power-platform', 'Low-code platform'],
  ['Power Apps', 'tech-icons/power-apps', 'Business apps'],
  ['Power Automate', 'tech-icons/power-automate', 'Workflow automation'],
  ['Power BI', 'tech-icons/power-bi', 'Analytics and reporting'],
  ['Power Pages', 'tech-icons/power-pages', 'Business websites'],
  ['Copilot Studio', 'tech-icons/copilot-studio', 'Agents and copilots'],
  ['Microsoft 365 Copilot', 'tech-icons/m365-copilot', 'AI assistant across Microsoft 365'],
  // Copilot Cowork has no product icon of its own; it runs inside Microsoft 365 Copilot under the Copilot logo.
  ['Copilot Cowork', 'tech-icons/m365-copilot', 'Agentic tasks across Microsoft 365'],
  ['Microsoft Agent 365', 'tech-icons/agent-365', 'Agent registry and governance'],
  ['Dataverse', 'tech-icons/dataverse', 'Business data platform'],
  ['SharePoint', 'sharepoint', 'Content and collaboration'],
  ['AI Builder', 'tech-icons/ai-builder', 'AI in apps and flows'],
  ['Microsoft Foundry', 'tech-icons/foundry', 'AI apps and agents'],
  ['Foundry Agent Service', 'tech-icons/foundry-agent-service', 'Hosted AI agents'],
  ['Foundry Models', 'tech-icons/foundry-models', 'Model catalogue'],
  ['Azure OpenAI', 'tech-icons/azure-openai', 'OpenAI models on Azure'],
  ['Foundry IQ', 'tech-icons/foundry-iq', 'Knowledge and grounding'],
  ['Foundry Control Plane', 'tech-icons/foundry-control-plane', 'Agent governance'],
  ['Microsoft Agent Framework', 'logos/agent-framework.png', 'Agents and multi-agent workflows'],
  ['Model Context Protocol', 'mcp', 'Open protocol for agent tools'],
  ['Microsoft Azure', 'azure', 'Cloud platform'],
  ['Logic Apps', 'tech-icons/logic-apps', 'Integration workflows'],
  ['Azure Functions', 'tech-icons/functions', 'Serverless compute'],
  ['API Management', 'tech-icons/api-management', 'API gateway'],
  ['Microsoft Entra ID', 'tech-icons/entra-id', 'Identity and access'],
  ['Managed identities', 'tech-icons/managed-identity', 'Secret-free authentication'],
  ['Databricks', 'databricks', 'Data and AI platform'],
  ['Azure DevOps', 'tech-icons/azure-devops', 'ALM and pipelines'],
  ['GitHub Copilot', 'tech-icons/github-copilot', 'AI pair programmer'],
  ['Figma', 'figma', 'UI and UX design'],
];
// The three areas of work, as plain text for the site assistant.
export const areas = [
  {
    label: '01 / ENGINEERING', title: 'Power Platform', logo: 'power-platform',
    summary: 'Architecting maintainable business applications on a well-modelled Dataverse foundation, with ALM and governance built in from day one.',
    capabilities: [
      'Power Apps (canvas, model-driven and code apps)', 'Power Automate (cloud and desktop flows)', 'Power BI', 'Power Pages',
      'Copilot Studio', 'Dataverse', 'AI Builder', 'Process mining', 'Connectors and custom connectors',
      'Application lifecycle management (ALM) with pipelines and Azure DevOps', 'Managed Environments, DLP policies and governance',
      'Power Platform CLI',
    ],
  },
  {
    label: '02 / INTELLIGENCE', title: 'Agentic AI & Copilots', logo: 'foundry',
    summary: 'Designing grounded, governed agents that reason over enterprise data and act through secure, well-defined tools.',
    capabilities: [
      'Microsoft Foundry and Azure AI agents', 'AI agent orchestration', 'Model Context Protocol (MCP)', 'Agent grounding with Foundry IQ',
      'Agent evaluation', 'Enterprise AI security and governance', 'Databricks Genie integrations',
    ],
  },
  {
    label: '03 / ARCHITECTURE', title: 'Cloud & Integration', logo: 'azure',
    summary: 'Connecting apps, agents and data through secure, identity-first integration patterns on Azure.',
    capabilities: [
      'Azure Logic Apps', 'Azure Functions', 'Secure API integrations', 'Microsoft Entra ID authentication', 'Managed identities',
      'Azure SQL and Databricks', 'Enterprise data integration',
    ],
  },
];
