// Copies the official Microsoft product icons used by the Technology Ecosystem explorer into public/tech-icons/,
// byte for byte (never edited, recoloured or redrawn), and writes src/data/tech-icons.json: for every icon its
// source package, the file's path inside that package and a SHA-256 checksum, so the inventory stays verifiable.
//
// Usage: node scripts/import-tech-icons.mjs <folder with the extracted packages>
//   <folder>/azure   Azure_Public_Service_Icons_V25.zip   https://learn.microsoft.com/azure/architecture/icons/
//   <folder>/pp      Power-Platform-icons-scalable.zip    https://learn.microsoft.com/power-platform/guidance/icons
//   <folder>/d365    Dynamics-365-icons-scalable.zip      https://learn.microsoft.com/dynamics365/get-started/icons
//   <folder>/entra   Microsoft Entra architecture icons   https://learn.microsoft.com/entra/architecture/architecture-icons
//   <folder>/fabric  Icons.zip (@fabric-msft/svg-icons)   https://learn.microsoft.com/fabric/fundamentals/icons
//   <folder>/fluent  npm pack @fluentui/svg-icons@1.1.348  https://github.com/microsoft/fluentui-system-icons (MIT)
//   <folder>/octicons npm pack @primer/octicons@19.43.0    https://primer.style/octicons (MIT, published by GitHub)
//
// Product logos come from the Microsoft architecture icon packs. Features, Microsoft 365 apps and other technologies
// without a product logo in those packs use a concept icon from Microsoft's Fluent UI System Icons (GitHub products:
// GitHub's own Octicons). Concept icons are shown as such in the explorer and never presented as product logos.
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = process.argv[2];
if (!root) { console.error('Usage: node scripts/import-tech-icons.mjs <extracted packages folder>'); process.exit(1); }

export const PACKS = {
  azure: { name: 'Azure Public Service Icons V25', page: 'https://learn.microsoft.com/en-us/azure/architecture/icons/', terms: 'microsoft-architecture-icons' },
  pp: { name: 'Microsoft Power Platform icons (scalable)', page: 'https://learn.microsoft.com/en-us/power-platform/guidance/icons', terms: 'microsoft-architecture-icons' },
  d365: { name: 'Dynamics 365 icons (scalable)', page: 'https://learn.microsoft.com/en-us/dynamics365/get-started/icons', terms: 'microsoft-architecture-icons' },
  entra: { name: 'Microsoft Entra architecture icons (Oct 2023)', page: 'https://learn.microsoft.com/en-us/entra/architecture/architecture-icons', terms: 'microsoft-entra-icons' },
  fabric: { name: 'Microsoft Fabric icons (@fabric-msft/svg-icons 6.1.0)', page: 'https://learn.microsoft.com/en-us/fabric/fundamentals/icons', terms: 'microsoft-fabric-icons' },
  fluent: { name: 'Microsoft Fluent UI System Icons (@fluentui/svg-icons 1.1.348)', page: 'https://github.com/microsoft/fluentui-system-icons', terms: 'fluent-system-icons', concept: true },
  octicons: { name: 'GitHub Octicons (@primer/octicons 19.43.0)', page: 'https://primer.style/octicons/', terms: 'octicons', concept: true },
};

// technology id -> [package, file name inside the package]
const ICONS = {
  'power-platform': ['pp', 'PowerPlatform_scalable.svg'],
  'power-apps': ['pp', 'PowerApps_scalable.svg'],
  'power-automate': ['pp', 'PowerAutomate_scalable.svg'],
  'power-pages': ['pp', 'PowerPages_scalable.svg'],
  'copilot-studio': ['pp', 'CopilotStudio_scalable.svg'],
  'dataverse': ['pp', 'Dataverse_scalable.svg'],
  'ai-builder': ['pp', 'AIBuilder_scalable.svg'],
  'agent-365': ['pp', 'Agent365_scalable.svg'],

  'power-bi': ['fabric', 'power_bi_48_color.svg'],
  'fabric': ['fabric', 'fabric_48_color.svg'],
  'onelake': ['fabric', 'one_lake_48_color.svg'],
  'purview': ['fabric', 'purview_48_color.svg'],
  'real-time-intelligence': ['fabric', 'real_time_intelligence_48_color.svg'],
  'lakehouse': ['fabric', 'lakehouse_64_item.svg'],
  'fabric-warehouse': ['fabric', 'data_warehouse_64_item.svg'],
  'fabric-data-factory': ['fabric', 'data_factory_64_item.svg'],
  'fabric-pipeline': ['fabric', 'pipeline_64_item.svg'],
  'dataflow-gen2': ['fabric', 'dataflow_gen2_64_item.svg'],
  'fabric-notebook': ['fabric', 'notebook_64_item.svg'],
  'eventstream': ['fabric', 'eventstream_64_item.svg'],
  'eventhouse': ['fabric', 'event_house_64_item.svg'],
  'semantic-model': ['fabric', 'semantic_model_64_item.svg'],
  'fabric-data-agent': ['fabric', 'data_agent_64_item.svg'],

  'foundry': ['azure', '035746832-icon-service-AI-Foundry.svg'],
  'foundry-agent-service': ['azure', '038470523-icon-service-Foundry-Agent-Service.svg'],
  'foundry-models': ['azure', '038470614-icon-service-Foundry-Models.svg'],
  'foundry-iq': ['azure', '038470497-icon-service-Azure-AI-Foundry-IQ.svg'],
  'foundry-control-plane': ['azure', '038470534-icon-service-Foundry-Control-Plane.svg'],
  'azure-openai': ['azure', '03438-icon-service-Azure-OpenAI.svg'],
  'ai-search': ['azure', '10044-icon-service-Cognitive-Search.svg'],
  'content-safety': ['azure', '03390-icon-service-Content-Safety.svg'],
  'document-intelligence': ['azure', '00819-icon-service-Form-Recognizers.svg'],
  'speech': ['azure', '00797-icon-service-Speech-Services.svg'],
  'language': ['azure', '02876-icon-service-Language.svg'],
  'vision': ['azure', '00792-icon-service-Computer-Vision.svg'],
  'translator': ['azure', '00800-icon-service-Translator-Text.svg'],
  'azure-ml': ['azure', '038470510-icon-service-Azure-Machine-Learning.svg'],
  'bot-service': ['azure', '10165-icon-service-Bot-Services.svg'],
  'logic-apps': ['azure', '02631-icon-service-Logic-Apps.svg'],
  'functions': ['azure', '10029-icon-service-Function-Apps.svg'],
  'api-management': ['azure', '10042-icon-service-API-Management-Services.svg'],
  'api-center': ['azure', '03291-icon-service-API-Center.svg'],
  'service-bus': ['azure', '10836-icon-service-Azure-Service-Bus.svg'],
  'event-grid': ['azure', '10206-icon-service-Event-Grid-Topics.svg'],
  'event-hubs': ['azure', '00039-icon-service-Event-Hubs.svg'],
  'azure-data-factory': ['azure', '10126-icon-service-Data-Factories.svg'],
  'app-service': ['azure', '10035-icon-service-App-Services.svg'],
  'static-web-apps': ['azure', '01007-icon-service-Static-Apps.svg'],
  'container-apps': ['azure', '02989-icon-service-Container-Apps-Environments.svg'],
  'aks': ['azure', '10023-icon-service-Kubernetes-Services.svg'],
  'container-registry': ['azure', '10105-icon-service-Container-Registries.svg'],
  'storage': ['azure', '10086-icon-service-Storage-Accounts.svg'],
  'cosmos-db': ['azure', '10121-icon-service-Azure-Cosmos-DB.svg'],
  'sql-database': ['azure', '10130-icon-service-SQL-Database.svg'],
  'virtual-network': ['azure', '10061-icon-service-Virtual-Networks.svg'],
  'private-endpoint': ['azure', '02579-icon-service-Private-Endpoints.svg'],
  'front-door': ['azure', '10073-icon-service-Front-Door-and-CDN-Profiles.svg'],
  'key-vault': ['azure', '10245-icon-service-Key-Vaults.svg'],
  'monitor': ['azure', '00001-icon-service-Monitor.svg'],
  'app-insights': ['azure', '00012-icon-service-Application-Insights.svg'],
  'log-analytics': ['azure', '00009-icon-service-Log-Analytics-Workspaces.svg'],
  'defender-for-cloud': ['azure', '10241-icon-service-Microsoft-Defender-for-Cloud.svg'],
  'sentinel': ['azure', '10248-icon-service-Azure-Sentinel.svg'],
  'azure-policy': ['azure', '10316-icon-service-Policy.svg'],
  'managed-identity': ['azure', '10227-icon-service-Managed-Identities.svg'],
  'conditional-access': ['azure', '10233-icon-service-Conditional-Access.svg'],
  'app-registrations': ['azure', '10232-icon-service-App-Registrations.svg'],
  'cost-management': ['azure', '10019-icon-service-Cost-Management.svg'],
  'azure-devops': ['azure', '10261-icon-service-Azure-DevOps.svg'],
  'load-testing': ['azure', '02944-icon-service-Azure-Load-Testing.svg'],

  'entra-id': ['entra', 'Microsoft Entra ID color icon.svg'],
  'entra-id-governance': ['entra', 'Microsoft Entra ID Governance color icon.svg'],
  'entra-workload-id': ['entra', 'Microsoft Entra Workload ID color icon.svg'],

  'dynamics-365': ['d365', 'Dynamics365_scalable.svg'],
  'd365-sales': ['d365', 'Sales_scalable.svg'],
  'd365-customer-service': ['d365', 'CustomerServices_scalable.svg'],
  'd365-contact-center': ['d365', 'ContactCenter_scalable.svg'],
  'd365-field-service': ['d365', 'FieldService_scalable.svg'],
  'd365-customer-insights': ['d365', 'CustomerInsights_scalable.svg'],
  'd365-finance': ['d365', 'Finance_scalable.svg'],
  'd365-supply-chain': ['d365', 'SupplyChainManagement_scalable.svg'],
  'd365-project-operations': ['d365', 'ProjectOperations_scalable.svg'],
  'business-central': ['d365', 'BusinessCentral_scalable.svg'],

  // Microsoft Copilot: the Copilot mark published in the Fabric icon package.
  'm365-copilot': ['fabric', 'copilot_48_color.svg'],

  // Concept icons (Fluent UI System Icons, colour variants where Microsoft publishes one).
  'm365': ['fluent', 'apps_48_color.svg'],
  'teams': ['fluent', 'people_team_48_color.svg'],
  'sharepoint': ['fluent', 'document_folder_24_color.svg'],
  'exchange': ['fluent', 'mail_48_color.svg'],
  'onedrive': ['fluent', 'cloud_48_color.svg'],
  'graph': ['fluent', 'people_interwoven_48_color.svg'],
  'work-iq': ['fluent', 'lightbulb_filament_48_color.svg'],
  'copilot-cowork': ['fluent', 'clipboard_task_24_color.svg'],
  'agent-builder': ['fluent', 'bot_sparkle_24_color.svg'],
  'fabric-iq': ['fluent', 'data_trending_48_color.svg'],
  'pp-connectors': ['fluent', 'link_multiple_24_color.svg'],
  'managed-environments': ['fluent', 'shield_checkmark_48_color.svg'],
  'dlp-policies': ['fluent', 'lock_shield_48_color.svg'],
  'pp-pipelines': ['fluent', 'rocket_48_regular.svg'],
  'pac-cli': ['fluent', 'code_24_color.svg'],
  'mcp': ['fluent', 'plug_connected_48_regular.svg'],
  'agent-framework': ['fluent', 'code_block_48_color.svg'],
  'entra-agent-id': ['fluent', 'person_key_32_color.svg'],
  'copilot-harness': ['fluent', 'agents_48_color.svg'],
  'cs-customer-harness': ['fluent', 'headset_48_color.svg'],
  'cs-standard-harness': ['fluent', 'text_bullet_list_square_48_color.svg'],
  'cs-knowledge': ['fluent', 'book_database_32_color.svg'],
  'cs-tools': ['fluent', 'wrench_screwdriver_32_color.svg'],
  'cs-skills': ['fluent', 'book_open_lightbulb_32_color.svg'],
  'cs-memory': ['fluent', 'brain_circuit_48_regular.svg'],
  'cs-hooks': ['fluent', 'flash_32_regular.svg'],
  'cs-sandbox': ['fluent', 'beaker_32_regular.svg'],
  'cs-workflows': ['fluent', 'arrow_clockwise_dashes_settings_48_color.svg'],
  'agent-flows': ['fluent', 'flow_32_regular.svg'],
  'cs-apps': ['fluent', 'apps_list_detail_32_color.svg'],
  'foundry-prompt-agents': ['fluent', 'bot_24_color.svg'],
  'foundry-voice-agents': ['fluent', 'mic_48_color.svg'],
  'foundry-hosted-agents': ['fluent', 'box_48_regular.svg'],
  'foundry-toolbox': ['fluent', 'toolbox_32_color.svg'],
  'foundry-portal': ['fluent', 'globe_desktop_24_regular.svg'],
  'foundry-sdks': ['fluent', 'window_dev_tools_24_regular.svg'],
  'foundry-memory': ['fluent', 'brain_circuit_32_regular.svg'],
  'foundry-workflows': ['fluent', 'branch_fork_32_regular.svg'],
  'foundry-fine-tuning': ['fluent', 'options_32_color.svg'],
  'foundry-observability': ['fluent', 'data_line_32_color.svg'],
  'foundry-evaluations': ['fluent', 'clipboard_checkmark_24_regular.svg'],
  'foundry-red-teaming': ['fluent', 'shield_error_32_regular.svg'],
  'tool-web-search': ['fluent', 'search_sparkle_48_color.svg'],
  'tool-code-interpreter': ['fluent', 'code_block_32_color.svg'],
  'tool-file-search': ['fluent', 'document_text_48_color.svg'],
  'tool-openapi': ['fluent', 'link_32_color.svg'],
  'tool-a2a': ['fluent', 'people_chat_48_color.svg'],
  'tool-browser': ['fluent', 'globe_24_color.svg'],
  'foundry-skills': ['fluent', 'book_open_48_color.svg'],
  'la-autonomous': ['fluent', 'bot_24_color.svg'],
  'la-conversational': ['fluent', 'chat_multiple_24_color.svg'],

  // Feature-level components of the deeper diagrams.
  'pa-canvas': ['fluent', 'paint_brush_32_color.svg'],
  'pa-model-driven': ['fluent', 'table_32_color.svg'],
  'pa-code-apps': ['fluent', 'code_block_24_regular.svg'],
  'pa-generative-pages': ['fluent', 'document_one_page_sparkle_24_regular.svg'],
  'pages-server-logic': ['fluent', 'server_24_regular.svg'],
  'pa-cloud-flows': ['fluent', 'cloud_flow_24_regular.svg'],
  'pa-desktop-flows': ['fluent', 'desktop_flow_24_regular.svg'],
  'process-mining': ['fluent', 'data_funnel_24_regular.svg'],
  'ai-builder-prompts': ['fluent', 'prompt_24_regular.svg'],
  'custom-connectors': ['fluent', 'plug_connected_add_20_regular.svg'],
  'dataverse-mcp': ['fluent', 'plug_connected_settings_24_regular.svg'],
  'dataverse-logic': ['fluent', 'puzzle_piece_24_regular.svg'],
  'dataverse-fabric-link': ['fluent', 'link_multiple_24_regular.svg'],
  'pp-admin-center': ['fluent', 'settings_24_color.svg'],
  'pp-environment-groups': ['fluent', 'group_24_regular.svg'],
  'pp-solutions': ['fluent', 'box_multiple_24_regular.svg'],
  'pp-git': ['fluent', 'branch_compare_24_regular.svg'],
  'pp-build-tools': ['fluent', 'wrench_24_regular.svg'],
  'pp-gh-actions': ['fluent', 'play_circle_24_regular.svg'],
  'pp-solution-checker': ['fluent', 'checkmark_circle_24_color.svg'],
  'ais-vector': ['fluent', 'arrow_split_24_regular.svg'],
  'ais-semantic': ['fluent', 'text_sort_ascending_24_regular.svg'],
  'ais-agentic': ['fluent', 'search_sparkle_24_regular.svg'],
  'content-understanding': ['fluent', 'document_search_24_regular.svg'],
  'di-prebuilt': ['fluent', 'document_table_24_regular.svg'],
  'language-pii': ['fluent', 'person_lock_24_regular.svg'],
  'voice-live': ['fluent', 'mic_sparkle_24_regular.svg'],
  'doc-translation': ['fluent', 'translate_24_regular.svg'],
  'prompt-shields': ['fluent', 'shield_prohibited_24_regular.svg'],
  'groundedness': ['fluent', 'checkmark_starburst_24_regular.svg'],
  'copy-job': ['fabric', 'copy_job_64_item.svg'],
  'fabric-mirroring': ['fabric', 'mirrored_generic_database_64_item.svg'],
  'rt-hub': ['fluent', 'live_24_regular.svg'],
  'fabric-sql-db': ['fabric', 'sql_database_64_item.svg'],
  'onelake-shortcuts': ['fluent', 'link_24_regular.svg'],
  'onelake-catalog': ['fluent', 'library_24_regular.svg'],
  'direct-lake': ['fluent', 'flash_24_regular.svg'],
  'fabric-activator': ['fluent', 'alert_on_24_regular.svg'],
  'fabric-copilot': ['fabric', 'copilot_48_color.svg'],
  'apim-ai-gateway': ['azure', '037838045-icon-service-AI-Gateway.svg'],
  'apim-mcp': ['fluent', 'plug_connected_24_regular.svg'],
  'la-mcp': ['fluent', 'plug_disconnected_24_regular.svg'],
  'la-connectors': ['azure', '10048-icon-service-API-Connections.svg'],
  'la-b2b': ['fluent', 'building_multiple_24_regular.svg'],
  'durable-functions': ['fluent', 'timer_24_regular.svg'],
  'functions-mcp': ['fluent', 'code_24_regular.svg'],
  'eventgrid-mqtt': ['fluent', 'router_24_regular.svg'],
  'researcher': ['fluent', 'book_search_24_regular.svg'],
  'declarative-agents': ['fluent', 'bot_sparkle_24_regular.svg'],
  'copilot-connectors': ['fluent', 'link_24_regular.svg'],
  'agents-sdk': ['fluent', 'code_block_24_regular.svg'],
  'agents-toolkit': ['fluent', 'toolbox_24_regular.svg'],
  'sharepoint-agents': ['fluent', 'bot_24_regular.svg'],
  'agent-store': ['fluent', 'store_microsoft_24_regular.svg'],
  'copilot-control': ['fluent', 'shield_task_24_regular.svg'],
  'aca-sessions': ['fluent', 'window_console_20_regular.svg'],
  'aca-gpu': ['fluent', 'developer_board_24_regular.svg'],
  'aks-automatic': ['azure', '03543-icon-service-AKS-Automatic.svg'],
  'waf': ['azure', '10362-icon-service-Web-Application-Firewall-Policies(WAF).svg'],
  'azure-firewall': ['azure', '10084-icon-service-Firewalls.svg'],
  'expressroute': ['azure', '10079-icon-service-ExpressRoute-Circuits.svg'],
  'cosmos-vector': ['fluent', 'data_scatter_24_regular.svg'],
  'app-slots': ['fluent', 'arrow_swap_24_regular.svg'],
  'advisor': ['azure', '00003-icon-service-Advisor.svg'],
  'entra-pim': ['azure', '02251-icon-service-Entra-Privleged-Identity-Management.svg'],
  'entra-id-protection': ['azure', '10231-icon-service-Entra-ID-Protection.svg'],
  'entra-external-id': ['azure', '03425-icon-service-external-id.svg'],
  'global-secure-access': ['azure', '03309-icon-service-Entra-Global-Secure-Access.svg'],
  'defender-ai': ['fluent', 'shield_keyhole_24_regular.svg'],
  'defender-cspm': ['fluent', 'shield_checkmark_24_regular.svg'],
  'defender-xdr': ['fluent', 'shield_globe_24_regular.svg'],
  'security-copilot': ['fluent', 'shield_lock_24_regular.svg'],
  'sentinel-lake': ['fluent', 'database_search_24_regular.svg'],
  'purview-dspm-ai': ['fluent', 'lock_shield_24_regular.svg'],
  'purview-labels': ['fluent', 'tag_24_regular.svg'],
  'purview-dlp': ['fluent', 'document_lock_24_regular.svg'],
  'gh-coding-agent': ['octicons', 'agent-24.svg'],
  'gh-code-review': ['octicons', 'git-pull-request-24.svg'],
  'gh-advanced-security': ['octicons', 'shield-check-24.svg'],
  'gh-codespaces': ['octicons', 'codespaces-24.svg'],
  'ado-boards': ['fluent', 'board_24_regular.svg'],
  'ado-repos': ['fluent', 'branch_fork_24_regular.svg'],
  'ado-pipelines': ['fluent', 'rocket_24_regular.svg'],
  'ado-test-plans': ['fluent', 'beaker_24_regular.svg'],
  'bicep': ['fluent', 'document_code_16_regular.svg'],
  'azd': ['fluent', 'window_console_20_regular.svg'],
  'sales-copilot': ['fabric', 'copilot_48_color.svg'],
  'sales-qual-agent': ['fluent', 'person_star_24_regular.svg'],
  'd365-service-agents': ['fluent', 'headset_24_regular.svg'],
  'procurement-agent': ['fluent', 'box_checkmark_24_regular.svg'],
  'erp-mcp': ['fluent', 'plug_connected_24_regular.svg'],
  'ci-journeys': ['fluent', 'arrow_routing_24_regular.svg'],
  'ci-data': ['fluent', 'people_audience_24_regular.svg'],
  'dual-write': ['fluent', 'arrow_sync_circle_24_regular.svg'],
  'cs-computer-use': ['fluent', 'cursor_click_24_regular.svg'],
  // GitHub products: GitHub's own Octicons.
  'github': ['octicons', 'mark-github-24.svg'],
  'github-actions': ['octicons', 'workflow-24.svg'],
  'github-copilot': ['octicons', 'copilot-24.svg'],
};

const walk = (dir) => readdirSync(dir).flatMap(n => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = Object.fromEntries(Object.keys(PACKS).map(k => [k, walk(join(root, k))]));
// The Entra package ships colour and black-and-white sets with the same names: use the colour set.
const pick = (pack, name) => {
  const hits = files[pack].filter(f => f.endsWith(sep + name) && !/BW icons/i.test(f) && !/\/svg\/.*\/svg\//.test(f));
  if (!hits.length) throw new Error(`${pack}: ${name} not found`);
  return hits.sort((a, b) => a.length - b.length)[0];   // Azure repeats some icons in several folders: same bytes
};

const out = 'public/tech-icons';
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
// The MIT notices for the Fabric, Fluent and Octicons files travel with the icons.
copyFileSync('scripts/tech-icon-licenses.txt', join(out, 'LICENSES.txt'));
const manifest = {};
for (const [id, [pack, name]] of Object.entries(ICONS)) {
  const src = pick(pack, name);
  const bytes = readFileSync(src);
  if (!/<svg[\s>]/.test(bytes.toString('utf8'))) throw new Error(`${src} is not an SVG`);
  copyFileSync(src, join(out, id + '.svg'));
  manifest[id] = {
    path: `/tech-icons/${id}.svg`, pack, packageFile: relative(join(root, pack), src).split(sep).join('/'),
    sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length,
  };
}
writeFileSync('src/data/tech-icons.json', JSON.stringify({ packs: PACKS, icons: manifest }, null, 1) + '\n');
console.log(`${Object.keys(manifest).length} official icons copied to ${out}/`);
