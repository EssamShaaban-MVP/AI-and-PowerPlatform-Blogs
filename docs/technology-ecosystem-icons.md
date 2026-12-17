# Technology Ecosystem: icon inventory

This file is the record for the icons used by the Technology Ecosystem explorer
tool (`/tools/technology-ecosystem/`). Generated from
`src/data/tech-ecosystem.ts` and `src/data/tech-icons.json`.

## Rules

- Every icon is a published SVG, stored under `public/tech-icons/` and copied **byte for byte**
  (SHA-256 below). Nothing is redrawn, recoloured, cropped, hotlinked or AI-generated.
- **Product icons** come from Microsoft's official architecture icon packs (Azure, Power Platform,
  Dynamics 365, Microsoft Entra, Microsoft Fabric) and are shown on a neutral tile.
- **Concept icons**: a feature or app with no product logo in those packs (Copilot Studio skills, memory,
  hooks, harnesses; Foundry Toolbox tools; Microsoft 365 apps; Copilot Cowork…) uses an icon from
  Microsoft's Fluent UI System Icons on a tinted tile. The details panel says it is a concept icon and
  not a product logo. GitHub products use GitHub's Octicons.
- A feature is drawn as a compact "Product · Feature" card (for example "Copilot Studio · Skills").
- To refresh the icons, stage the packs, then run `node scripts/import-tech-icons.mjs <packs-folder>`.
  The build fails if any technology has no icon.

## Sources and usage terms

| Pack | Source | Terms |
| --- | --- | --- |
| Azure Public Service Icons V25 | https://learn.microsoft.com/en-us/azure/architecture/icons/ | Microsoft permits the use of these icons in architectural diagrams, training materials, or documentation. You may copy, distribute, and display the icons only for the permitted use unless granted explicit permission by Microsoft. Microsoft reserves all other rights. Do not crop, flip, rotate, distort or change the icons, or use them to represent your own product or service. |
| Microsoft Power Platform icons (scalable) | https://learn.microsoft.com/en-us/power-platform/guidance/icons | Microsoft permits the use of these icons in architectural diagrams, training materials, or documentation. You may copy, distribute, and display the icons only for the permitted use unless granted explicit permission by Microsoft. Microsoft reserves all other rights. Do not crop, flip, rotate, distort or change the icons, or use them to represent your own product or service. |
| Dynamics 365 icons (scalable) | https://learn.microsoft.com/en-us/dynamics365/get-started/icons | Microsoft permits the use of these icons in architectural diagrams, training materials, or documentation. You may copy, distribute, and display the icons only for the permitted use unless granted explicit permission by Microsoft. Microsoft reserves all other rights. Do not crop, flip, rotate, distort or change the icons, or use them to represent your own product or service. |
| Microsoft Entra architecture icons (Oct 2023) | https://learn.microsoft.com/en-us/entra/architecture/architecture-icons | Same permitted use (architectural diagrams, training materials, documentation). Additionally: do not use the icons in marketing communications. |
| Microsoft Fabric icons (@fabric-msft/svg-icons 6.1.0) | https://learn.microsoft.com/en-us/fabric/fundamentals/icons | Published by Microsoft in the npm package `@fabric-msft/svg-icons` under the MIT License; the Fabric icons page also permits use in architectural diagrams, training materials and documentation and asks not to crop, flip, rotate or distort them. |
| Microsoft Fluent UI System Icons (@fluentui/svg-icons 1.1.348) | https://github.com/microsoft/fluentui-system-icons | Published by Microsoft in the npm package `@fluentui/svg-icons` under the MIT License. Used as concept icons only (see Rules). |
| GitHub Octicons (@primer/octicons 19.43.0) | https://primer.style/octicons/ | Published by GitHub in the npm package `@primer/octicons` under the MIT License. Used for GitHub products. |

Microsoft, Azure, Microsoft 365, Power Platform, Dynamics 365, Microsoft Entra, Microsoft Fabric, GitHub and the related
product names and icons are trademarks of the Microsoft group of companies. This site is not affiliated with or
endorsed by Microsoft or GitHub. The icons identify the products in architecture diagrams only.

## Icons in use (272)

| Technology | Pack | File in the pack | SHA-256 |
| --- | --- | --- | --- |
| AI gateway | azure | `Azure_Public_Service_Icons/Icons/new icons/037838045-icon-service-AI-Gateway.svg` | `d5177fe8fb6f0950…` |
| AKS Automatic | azure | `Azure_Public_Service_Icons/Icons/compute/03543-icon-service-AKS-Automatic.svg` | `c42ebdd48e100f4c…` |
| App registrations | azure | `Azure_Public_Service_Icons/Icons/other/10232-icon-service-App-Registrations.svg` | `bad6673e76100221…` |
| Application Insights | azure | `Azure_Public_Service_Icons/Icons/devops/00012-icon-service-Application-Insights.svg` | `36c73dea8b1598fb…` |
| Azure Advisor | azure | `Azure_Public_Service_Icons/Icons/management + governance/00003-icon-service-Advisor.svg` | `f2a97cf6149f5025…` |
| Azure AI Bot Service | azure | `Azure_Public_Service_Icons/Icons/ai + machine learning/10165-icon-service-Bot-Services.svg` | `df1d3d5d84d2f1fa…` |
| Azure AI Content Safety | azure | `Azure_Public_Service_Icons/Icons/ai + machine learning/03390-icon-service-Content-Safety.svg` | `b684188aefa0eaac…` |
| Azure AI Document Intelligence | azure | `Azure_Public_Service_Icons/Icons/ai + machine learning/00819-icon-service-Form-Recognizers.svg` | `196e5db33e320273…` |
| Azure AI Language | azure | `Azure_Public_Service_Icons/Icons/ai + machine learning/02876-icon-service-Language.svg` | `f12b76e62d2d0b5a…` |
| Azure AI Search | azure | `Azure_Public_Service_Icons/Icons/web/10044-icon-service-Cognitive-Search.svg` | `f7af1213ce089236…` |
| Azure AI Speech | azure | `Azure_Public_Service_Icons/Icons/ai + machine learning/00797-icon-service-Speech-Services.svg` | `3f758eccdf371534…` |
| Azure AI Translator | azure | `Azure_Public_Service_Icons/Icons/ai + machine learning/00800-icon-service-Translator-Text.svg` | `0b78d8d8cce8f9f6…` |
| Azure AI Vision | azure | `Azure_Public_Service_Icons/Icons/ai + machine learning/00792-icon-service-Computer-Vision.svg` | `e8c8ac48a0b516a0…` |
| Azure API Center | azure | `Azure_Public_Service_Icons/Icons/web/03291-icon-service-API-Center.svg` | `3a14d20c47cf4cf8…` |
| Azure API Management | azure | `Azure_Public_Service_Icons/Icons/web/10042-icon-service-API-Management-Services.svg` | `cf794288575f2f7b…` |
| Azure App Service | azure | `Azure_Public_Service_Icons/Icons/web/10035-icon-service-App-Services.svg` | `529d83fc80637a96…` |
| Azure Container Apps | azure | `Azure_Public_Service_Icons/Icons/other/02989-icon-service-Container-Apps-Environments.svg` | `3cf4ba9242e31496…` |
| Azure Container Registry | azure | `Azure_Public_Service_Icons/Icons/containers/10105-icon-service-Container-Registries.svg` | `c134b0a442f203a7…` |
| Azure Cosmos DB | azure | `Azure_Public_Service_Icons/Icons/iot/10121-icon-service-Azure-Cosmos-DB.svg` | `b6f1f2afac15762d…` |
| Azure Data Factory | azure | `Azure_Public_Service_Icons/Icons/analytics/10126-icon-service-Data-Factories.svg` | `a16a9c345c72e934…` |
| Azure DevOps | azure | `Azure_Public_Service_Icons/Icons/devops/10261-icon-service-Azure-DevOps.svg` | `15b5068ceeb28f0f…` |
| Azure Event Grid | azure | `Azure_Public_Service_Icons/Icons/integration/10206-icon-service-Event-Grid-Topics.svg` | `106cc8427fde7c55…` |
| Azure Event Hubs | azure | `Azure_Public_Service_Icons/Icons/iot/00039-icon-service-Event-Hubs.svg` | `55187fecea1de7b1…` |
| Azure Firewall | azure | `Azure_Public_Service_Icons/Icons/networking/10084-icon-service-Firewalls.svg` | `154c416cc15b95b7…` |
| Azure Front Door | azure | `Azure_Public_Service_Icons/Icons/web/10073-icon-service-Front-Door-and-CDN-Profiles.svg` | `b2e9c9a8b091a069…` |
| Azure Functions | azure | `Azure_Public_Service_Icons/Icons/iot/10029-icon-service-Function-Apps.svg` | `1a6c9c108d5f63f7…` |
| Azure Functions | azure | `Azure_Public_Service_Icons/Icons/iot/10029-icon-service-Function-Apps.svg` | `1a6c9c108d5f63f7…` |
| Azure Key Vault | azure | `Azure_Public_Service_Icons/Icons/security/10245-icon-service-Key-Vaults.svg` | `712b426f54f0fc50…` |
| Azure Kubernetes Service | azure | `Azure_Public_Service_Icons/Icons/compute/10023-icon-service-Kubernetes-Services.svg` | `81954a4815030574…` |
| Azure Load Testing | azure | `Azure_Public_Service_Icons/Icons/other/02944-icon-service-Azure-Load-Testing.svg` | `0695ec94282b67b1…` |
| Azure Logic Apps | azure | `Azure_Public_Service_Icons/Icons/iot/02631-icon-service-Logic-Apps.svg` | `3390e6337469e29d…` |
| Azure Machine Learning | azure | `Azure_Public_Service_Icons/Icons/ai + machine learning/038470510-icon-service-Azure-Machine-Learning.svg` | `66af628f9dd7e49d…` |
| Azure Monitor | azure | `Azure_Public_Service_Icons/Icons/monitor/00001-icon-service-Monitor.svg` | `1396f59a7d8fd750…` |
| Azure OpenAI in Foundry Models | azure | `Azure_Public_Service_Icons/Icons/ai + machine learning/03438-icon-service-Azure-OpenAI.svg` | `4859f2c78b6b81ac…` |
| Azure Policy | azure | `Azure_Public_Service_Icons/Icons/management + governance/10316-icon-service-Policy.svg` | `c3dc70003e793bf7…` |
| Azure Service Bus | azure | `Azure_Public_Service_Icons/Icons/integration/10836-icon-service-Azure-Service-Bus.svg` | `eaf42cb87aedf608…` |
| Azure SQL Database | azure | `Azure_Public_Service_Icons/Icons/databases/10130-icon-service-SQL-Database.svg` | `a26124a2b188ccf9…` |
| Azure Static Web Apps | azure | `Azure_Public_Service_Icons/Icons/web/01007-icon-service-Static-Apps.svg` | `c3075406ba25213b…` |
| Azure Storage | azure | `Azure_Public_Service_Icons/Icons/storage/10086-icon-service-Storage-Accounts.svg` | `7190d3bb14ce30ce…` |
| Azure Virtual Network | azure | `Azure_Public_Service_Icons/Icons/networking/10061-icon-service-Virtual-Networks.svg` | `64a5e75ecef2f9f6…` |
| B2B enterprise integration | azure | `Azure_Public_Service_Icons/Icons/integration/10218-icon-service-Integration-Accounts.svg` | `912338000e4074da…` |
| Browser automation | azure | `Azure_Public_Service_Icons/Icons/general/10783-icon-service-Browser.svg` | `d08afad9e64b5f69…` |
| Conditional Access | azure | `Azure_Public_Service_Icons/Icons/security/10233-icon-service-Conditional-Access.svg` | `a2b134ba1ea7e774…` |
| Connectors | azure | `Azure_Public_Service_Icons/Icons/web/10048-icon-service-API-Connections.svg` | `1b9fd9c3d3c8ac55…` |
| Cost Management | azure | `Azure_Public_Service_Icons/Icons/general/10019-icon-service-Cost-Management.svg` | `2eea56741367379e…` |
| Deployment slots | azure | `Azure_Public_Service_Icons/Icons/general/10849-icon-service-Web-Slots.svg` | `2c145450b7a380ed…` |
| ExpressRoute | azure | `Azure_Public_Service_Icons/Icons/networking/10079-icon-service-ExpressRoute-Circuits.svg` | `0087cb8e3027b750…` |
| External ID | azure | `Azure_Public_Service_Icons/Icons/identity/03425-icon-service-external-id.svg` | `d7060db7676627ee…` |
| Foundry Agent Service | azure | `Azure_Public_Service_Icons/Icons/ai + machine learning/038470523-icon-service-Foundry-Agent-Service.svg` | `aedb65eeb06c1d4f…` |
| Foundry Control Plane | azure | `Azure_Public_Service_Icons/Icons/ai + machine learning/038470534-icon-service-Foundry-Control-Plane.svg` | `948f257427b23fc9…` |
| Foundry IQ | azure | `Azure_Public_Service_Icons/Icons/ai + machine learning/038470497-icon-service-Azure-AI-Foundry-IQ.svg` | `245e33416ecc1c74…` |
| Foundry Models | azure | `Azure_Public_Service_Icons/Icons/ai + machine learning/038470614-icon-service-Foundry-Models.svg` | `9c671f141cb0e19b…` |
| Global Secure Access | azure | `Azure_Public_Service_Icons/Icons/identity/03309-icon-service-Entra-Global-Secure-Access.svg` | `8581a3f11997daac…` |
| ID Protection | azure | `Azure_Public_Service_Icons/Icons/identity/10231-icon-service-Entra-ID-Protection.svg` | `e623ef595ae24cbf…` |
| Log Analytics | azure | `Azure_Public_Service_Icons/Icons/monitor/00009-icon-service-Log-Analytics-Workspaces.svg` | `7a244a8d7260e84b…` |
| Managed identities | azure | `Azure_Public_Service_Icons/Icons/identity/10227-icon-service-Managed-Identities.svg` | `fa2e0fb863e81d79…` |
| Microsoft Defender for Cloud | azure | `Azure_Public_Service_Icons/Icons/security/10241-icon-service-Microsoft-Defender-for-Cloud.svg` | `23ab6fbba1cd0ac5…` |
| Microsoft Foundry | azure | `Azure_Public_Service_Icons/Icons/ai + machine learning/035746832-icon-service-AI-Foundry.svg` | `fab039a771f72780…` |
| Microsoft Sentinel | azure | `Azure_Public_Service_Icons/Icons/security/10248-icon-service-Azure-Sentinel.svg` | `754537541da48fd4…` |
| Private Endpoint | azure | `Azure_Public_Service_Icons/Icons/other/02579-icon-service-Private-Endpoints.svg` | `96de0bb7f0aeb122…` |
| Privileged Identity Management | azure | `Azure_Public_Service_Icons/Icons/identity/02251-icon-service-Entra-Privleged-Identity-Management.svg` | `dc24256babf9e22a…` |
| Sandboxes | azure | `Azure_Public_Service_Icons/Icons/new icons/038647133-icon-service-ACA-Sandboxes.svg` | `8607e43370333efd…` |
| Web Application Firewall | azure | `Azure_Public_Service_Icons/Icons/networking/10362-icon-service-Web-Application-Firewall-Policies(WAF).svg` | `b790e4e7b7617c81…` |
| AI Builder | pp | `Power Platform/AIBuilder_scalable.svg` | `09354060aae6bfd9…` |
| Copilot Studio agent | pp | `CopilotStudio_scalable.svg` | `c614fa6b9b7d3304…` |
| Microsoft Agent 365 | pp | `Agent365_scalable.svg` | `7d7988f5d29d3d3b…` |
| Microsoft Copilot Studio | pp | `CopilotStudio_scalable.svg` | `c614fa6b9b7d3304…` |
| Microsoft Dataverse | pp | `Power Platform/Dataverse_scalable.svg` | `df71c0111148d116…` |
| Microsoft Power Platform | pp | `Power Platform/PowerPlatform_scalable.svg` | `c58871d6adac53a5…` |
| Power Apps | pp | `Power Platform/PowerApps_scalable.svg` | `c357907ad0a2d24a…` |
| Power Automate | pp | `Power Platform/PowerAutomate_scalable.svg` | `2025db7bb3feec49…` |
| Power Pages | pp | `Power Platform/PowerPages_scalable.svg` | `7fdc8facba1b64c4…` |
| Dynamics 365 | d365 | `Dynamics 365 Product Family Icons/Dynamics365_scalable.svg` | `5017e931a0f5e724…` |
| Dynamics 365 Business Central | d365 | `Dynamics 365 App Icons/BusinessCentral_scalable.svg` | `5effb9327ab3914b…` |
| Dynamics 365 Contact Center | d365 | `Dynamics 365 App Icons/ContactCenter_scalable.svg` | `8b1a36486dbcdce1…` |
| Dynamics 365 Customer Insights | d365 | `Dynamics 365 App Icons/CustomerInsights_scalable.svg` | `dbdaedf0ada05ca3…` |
| Dynamics 365 Customer Service | d365 | `Dynamics 365 App Icons/CustomerServices_scalable.svg` | `ecea20ecc386e7b9…` |
| Dynamics 365 Field Service | d365 | `Dynamics 365 App Icons/FieldService_scalable.svg` | `b2d85d1a9abb5652…` |
| Dynamics 365 Finance | d365 | `Dynamics 365 App Icons/Finance_scalable.svg` | `ed70dcb092920267…` |
| Dynamics 365 Project Operations | d365 | `Dynamics 365 App Icons/ProjectOperations_scalable.svg` | `9eb30c022127faf8…` |
| Dynamics 365 Sales | d365 | `Dynamics 365 App Icons/Sales_scalable.svg` | `af510c3f019faab2…` |
| Dynamics 365 Supply Chain Management | d365 | `Dynamics 365 App Icons/SupplyChainManagement_scalable.svg` | `4590d6037d9ff7b2…` |
| Microsoft Entra ID | entra | `Microsoft Entra architecture icons - Oct 2023/Microsoft Entra color icons SVG/Microsoft Entra ID color icon.svg` | `efd9f54562bfb78b…` |
| Microsoft Entra ID Governance | entra | `Microsoft Entra architecture icons - Oct 2023/Microsoft Entra color icons SVG/Microsoft Entra ID Governance color icon.svg` | `b19ae8a696a9c351…` |
| Microsoft Entra Workload ID | entra | `Microsoft Entra architecture icons - Oct 2023/Microsoft Entra color icons SVG/Microsoft Entra Workload ID color icon.svg` | `f060c986a7f0bd07…` |
| Copilot in Dynamics 365 Sales | fabric | `v6.1.0/package/dist/svg/copilot_48_color.svg` | `e5a0ff6dc93e0f2c…` |
| Copilot in Fabric | fabric | `v6.1.0/package/dist/svg/copilot_48_color.svg` | `e5a0ff6dc93e0f2c…` |
| Copy job | fabric | `v6.1.0/package/dist/svg/copy_job_64_item.svg` | `41c20f55a1fcbe53…` |
| Data Factory in Fabric | fabric | `v6.1.0/package/dist/svg/data_factory_64_item.svg` | `0858f916feb4a74d…` |
| Data pipeline | fabric | `v6.1.0/package/dist/svg/pipeline_64_item.svg` | `7c928f8dfd6a31ff…` |
| Dataflow Gen2 | fabric | `v6.1.0/package/dist/svg/dataflow_gen2_64_item.svg` | `694390a986f60673…` |
| Eventhouse | fabric | `v6.1.0/package/dist/svg/event_house_64_item.svg` | `9d3805a744770579…` |
| Eventstream | fabric | `v6.1.0/package/dist/svg/eventstream_64_item.svg` | `3c762303d1702bc8…` |
| Fabric data agent | fabric | `v6.1.0/package/dist/svg/data_agent_64_item.svg` | `3659be62903c53c6…` |
| Fabric data agent | fabric | `v6.1.0/package/dist/svg/data_agent_64_item.svg` | `3659be62903c53c6…` |
| Fabric Data Warehouse | fabric | `v6.1.0/package/dist/svg/data_warehouse_64_item.svg` | `fb8eee23ff1b8717…` |
| Lakehouse | fabric | `v6.1.0/package/dist/svg/lakehouse_64_item.svg` | `fbf6da87a91ac447…` |
| Microsoft 365 Copilot | fabric | `v6.1.0/package/dist/svg/copilot_48_color.svg` | `e5a0ff6dc93e0f2c…` |
| Microsoft Fabric | fabric | `v6.1.0/package/dist/svg/fabric_48_color.svg` | `ef80d2edbfc1b045…` |
| Microsoft Purview | fabric | `v6.1.0/package/dist/svg/purview_48_color.svg` | `770db45103ee13f5…` |
| Mirroring | fabric | `v6.1.0/package/dist/svg/mirrored_generic_database_64_item.svg` | `7316b6067ef2c21f…` |
| Notebook | fabric | `v6.1.0/package/dist/svg/notebook_64_item.svg` | `169c2230621a597b…` |
| OneLake | fabric | `v6.1.0/package/dist/svg/one_lake_48_color.svg` | `23fe33bcc61e703f…` |
| Power BI | fabric | `v6.1.0/package/dist/svg/power_bi_48_color.svg` | `264abad01f50acaf…` |
| Real-Time Intelligence | fabric | `v6.1.0/package/dist/svg/real_time_intelligence_48_color.svg` | `c6aaaf246fb0a611…` |
| Semantic model | fabric | `v6.1.0/package/dist/svg/semantic_model_64_item.svg` | `87861c159d7b08bb…` |
| SQL database in Fabric | fabric | `v6.1.0/package/dist/svg/sql_database_64_item.svg` | `b0a04783c4941e5c…` |
| Activator | fluent | `alert_on_24_regular.svg` | `e814f5c0dd591753…` |
| After tool failure | fluent | `warning_24_color.svg` | `d1588472c44c1139…` |
| Agent Builder | fluent | `bot_sparkle_24_color.svg` | `53b93f2f145b92c4…` |
| Agent evaluation | fluent | `clipboard_checkmark_24_regular.svg` | `a8a57a712a2bb62c…` |
| Agent flows | fluent | `flow_32_regular.svg` | `dcc391bf60f012dd…` |
| Agent sandbox | fluent | `beaker_32_regular.svg` | `5955af18496f2261…` |
| Agent Store (Plugins) | fluent | `store_microsoft_24_regular.svg` | `3a487c93de017d27…` |
| Agent tools | fluent | `wrench_24_color.svg` | `e222ae25f2a6c399…` |
| Agent-to-agent (A2A) | fluent | `people_chat_48_color.svg` | `4c6a74fde74ffc60…` |
| Agent2Agent (A2A) agent | fluent | `people_chat_48_color.svg` | `4c6a74fde74ffc60…` |
| Agentic retrieval | fluent | `search_sparkle_24_regular.svg` | `c776014279df5e87…` |
| Agents in SharePoint | fluent | `bot_24_regular.svg` | `ca7cf9db50a39896…` |
| AI red teaming | fluent | `shield_error_32_regular.svg` | `9a167774420e7196…` |
| AI threat protection | fluent | `shield_keyhole_24_regular.svg` | `faee2877ad09a4b0…` |
| Analytics | fluent | `chart_multiple_24_color.svg` | `32d4c186d0968bbb…` |
| Apps in Copilot Studio | fluent | `apps_list_detail_32_color.svg` | `2145fe187966dd33…` |
| Autonomous agent workflows | fluent | `bot_24_color.svg` | `a1cf677f72808107…` |
| Azure Boards | fluent | `board_24_regular.svg` | `0c7dbf02e17ddb6d…` |
| Azure Developer CLI | fluent | `window_console_20_regular.svg` | `6d198e13d313e592…` |
| Azure Pipelines | fluent | `rocket_24_regular.svg` | `37b75332ba042a6c…` |
| Azure Repos | fluent | `branch_fork_24_regular.svg` | `4703c67bbc189345…` |
| Azure Test Plans | fluent | `beaker_24_regular.svg` | `859a1144f838cbeb…` |
| Bicep | fluent | `document_code_16_regular.svg` | `741916ce4a0677ee…` |
| Canvas apps | fluent | `paint_brush_32_color.svg` | `0cd2e5f2d308a501…` |
| Cloud flows | fluent | `cloud_flow_24_regular.svg` | `319d0315f05c4491…` |
| Cloud security posture | fluent | `shield_checkmark_24_regular.svg` | `275a70d23959422e…` |
| Code apps | fluent | `code_block_24_regular.svg` | `92cace314c2b288a…` |
| Code interpreter | fluent | `code_block_32_color.svg` | `e1cf97299d998b7b…` |
| Computer use | fluent | `desktop_cursor_24_regular.svg` | `dc47a23f801096a6…` |
| Computer use | fluent | `desktop_cursor_24_regular.svg` | `dc47a23f801096a6…` |
| Connected agents | fluent | `people_community_24_color.svg` | `333737f9f45c168b…` |
| Connectors | fluent | `link_multiple_24_color.svg` | `dcdef7c8d3c91af1…` |
| Content Understanding | fluent | `document_search_24_regular.svg` | `890d156f2b0d6e6a…` |
| Conversational agent workflows | fluent | `chat_multiple_24_color.svg` | `528912a2e4debb24…` |
| Conversations & responses | fluent | `chat_multiple_24_color.svg` | `528912a2e4debb24…` |
| Copilot connectors | fluent | `link_24_regular.svg` | `a85da99fb6983ae4…` |
| Copilot controls | fluent | `shield_task_24_regular.svg` | `e1879b45daf35401…` |
| Copilot Cowork | fluent | `clipboard_task_24_color.svg` | `4255eafc655c98c9…` |
| Custom connectors | fluent | `plug_connected_add_20_regular.svg` | `ec0228deb8dbfe6a…` |
| Customer Conversation harness | fluent | `headset_48_color.svg` | `53a08d54379e5436…` |
| Customer Insights - Data | fluent | `people_audience_24_regular.svg` | `0b852f0d1a27e8a9…` |
| Customer Insights - Journeys | fluent | `arrow_routing_24_regular.svg` | `9296fef3e0f175e2…` |
| Customer service agents | fluent | `headset_24_regular.svg` | `5c3294cb8045245c…` |
| Data loss prevention | fluent | `document_lock_24_regular.svg` | `30c13897f65a3d38…` |
| Data policies (DLP) | fluent | `lock_shield_48_color.svg` | `8a1cc582054ed676…` |
| Data security for AI | fluent | `lock_shield_24_regular.svg` | `99ec24b2727c5ca6…` |
| Dataverse MCP server | fluent | `plug_connected_settings_24_regular.svg` | `30e5873148f8b235…` |
| Declarative agents | fluent | `bot_sparkle_24_regular.svg` | `9b6b92dfcda62fe8…` |
| Desktop flows | fluent | `desktop_flow_24_regular.svg` | `b52be0d129028e6f…` |
| Direct Lake | fluent | `flash_24_regular.svg` | `fbab718604280ffc…` |
| Document translation | fluent | `translate_24_regular.svg` | `71f176c54ffbd8e4…` |
| Dual-write | fluent | `arrow_sync_circle_24_regular.svg` | `c1b2c3ca500922cd…` |
| Durable Functions | fluent | `timer_24_regular.svg` | `233663537d397e01…` |
| Dynamic sessions | fluent | `window_console_20_regular.svg` | `6d198e13d313e592…` |
| Environment groups | fluent | `group_24_regular.svg` | `4a7ad2db514f9805…` |
| Error | fluent | `error_circle_24_color.svg` | `abad344b77513fc4…` |
| Evaluations | fluent | `clipboard_checkmark_24_regular.svg` | `a8a57a712a2bb62c…` |
| Event triggers | fluent | `alert_24_color.svg` | `5b7fe49f18464872…` |
| Fabric IQ | fluent | `data_trending_48_color.svg` | `d619d549102b41b9…` |
| Fabric IQ | fluent | `data_trending_48_color.svg` | `d619d549102b41b9…` |
| File search | fluent | `document_text_48_color.svg` | `2f24ece3d9297b3a…` |
| File system read | fluent | `document_search_24_regular.svg` | `890d156f2b0d6e6a…` |
| File system write | fluent | `document_edit_24_color.svg` | `372b768099e6d014…` |
| Function calling | fluent | `code_24_color.svg` | `b3b2f8ab097efd98…` |
| Generative pages | fluent | `document_one_page_sparkle_24_regular.svg` | `e5fa986dcc5fd01e…` |
| Git integration | fluent | `branch_compare_24_regular.svg` | `cc723ceea79f6e8c…` |
| GitHub Actions for Power Platform | fluent | `play_circle_24_regular.svg` | `389ec5a50d4b4369…` |
| Groundedness detection | fluent | `checkmark_starburst_24_regular.svg` | `524d7b98495ad2be…` |
| Grounding with Bing Search | fluent | `search_sparkle_48_color.svg` | `4bfd87e6fe35a61b…` |
| Hooks | fluent | `flash_32_regular.svg` | `16dd71748a540afa…` |
| Hosted agents | fluent | `box_48_regular.svg` | `c57d111bac9ff9c3…` |
| Image generation | fluent | `image_24_color.svg` | `885a0692e6d7c222…` |
| Instructions | fluent | `clipboard_text_edit_24_color.svg` | `2ebfd0fdf810b4c7…` |
| Knowledge | fluent | `book_database_32_color.svg` | `065654f9dd93b004…` |
| Link to Microsoft Fabric | fluent | `link_multiple_24_regular.svg` | `90158cd07963f219…` |
| Logic Apps as MCP servers | fluent | `plug_disconnected_24_regular.svg` | `ef4e4977edf90287…` |
| Managed Environments | fluent | `shield_checkmark_48_color.svg` | `a283acfde08e222f…` |
| MCP bindings in Functions | fluent | `code_24_regular.svg` | `69e2c978bc3abf34…` |
| MCP for finance & operations | fluent | `plug_connected_24_regular.svg` | `95006159752582c3…` |
| MCP servers in API Management | fluent | `plug_connected_24_regular.svg` | `95006159752582c3…` |
| Memory | fluent | `brain_circuit_48_regular.svg` | `4fb3cce5ca2b88b5…` |
| Memory | fluent | `brain_circuit_32_regular.svg` | `899c56a6a287a1b5…` |
| Microsoft 365 | fluent | `apps_48_color.svg` | `505ec48d39467e8d…` |
| Microsoft 365 Agents SDK | fluent | `code_block_24_regular.svg` | `92cace314c2b288a…` |
| Microsoft 365 Agents Toolkit | fluent | `toolbox_24_regular.svg` | `c7967efb0de6a668…` |
| Microsoft Agent Framework | fluent | `code_block_48_color.svg` | `e1252e1b24eaa1fd…` |
| Microsoft Copilot harness | fluent | `agents_48_color.svg` | `56aa4e36568abaac…` |
| Microsoft Defender XDR | fluent | `shield_globe_24_regular.svg` | `fa29d359a49b02c2…` |
| Microsoft Entra Agent ID | fluent | `person_key_32_color.svg` | `4375a3e0b38b4f8f…` |
| Microsoft Graph | fluent | `people_interwoven_48_color.svg` | `35bfd8e36323cc29…` |
| Microsoft Teams | fluent | `people_team_48_color.svg` | `8437891711d8eaa0…` |
| Model | fluent | `lightbulb_24_color.svg` | `fb2d9468b15b9eb9…` |
| Model Context Protocol (MCP) | fluent | `plug_connected_48_regular.svg` | `090fc51aa909c67b…` |
| Model-driven apps | fluent | `table_32_color.svg` | `951b7fd400e8c77d…` |
| MQTT broker | fluent | `router_24_regular.svg` | `297a85da3ea2a56f…` |
| Observability | fluent | `data_line_32_color.svg` | `59068da567b9b3d9…` |
| OneDrive | fluent | `cloud_48_color.svg` | `2b590f8ff7c90364…` |
| OneLake catalog | fluent | `library_24_regular.svg` | `dd28bbc9a6d40ce1…` |
| OpenAPI tools | fluent | `link_32_color.svg` | `7d8fab5741ced986…` |
| Outlook & Exchange Online | fluent | `mail_48_color.svg` | `15892e43db8b077c…` |
| PII detection | fluent | `person_lock_24_regular.svg` | `05aacbc889f75879…` |
| Pipelines in Power Platform | fluent | `rocket_48_regular.svg` | `3237254ab0c13e70…` |
| Plug-ins & custom APIs | fluent | `puzzle_piece_24_regular.svg` | `b7d8db84ab4ed1e9…` |
| Post tool use | fluent | `receipt_24_color.svg` | `dc68c35c021e5c86…` |
| Power Platform admin center | fluent | `settings_24_color.svg` | `9da5015880e97947…` |
| Power Platform Build Tools | fluent | `wrench_24_regular.svg` | `7effb330ef490f37…` |
| Power Platform CLI | fluent | `code_24_color.svg` | `b3b2f8ab097efd98…` |
| Pre tool use | fluent | `shield_24_color.svg` | `5b0c394c827b6cc9…` |
| Prebuilt & custom models | fluent | `document_table_24_regular.svg` | `9649b4689bf8894c…` |
| Process mining | fluent | `data_funnel_24_regular.svg` | `ad22c1845add838f…` |
| Procurement Agent | fluent | `box_checkmark_24_regular.svg` | `cb945fe0405e87af…` |
| Prompt agents | fluent | `bot_24_color.svg` | `a1cf677f72808107…` |
| Prompt Shields | fluent | `shield_prohibited_24_regular.svg` | `220ca121224198fa…` |
| Prompts | fluent | `prompt_24_regular.svg` | `5d852e1b3d47c88b…` |
| Public websites | fluent | `globe_24_color.svg` | `cd82faf00572b673…` |
| Publish | fluent | `send_24_color.svg` | `d352525d7e91aec5…` |
| Real-Time hub | fluent | `live_24_regular.svg` | `f7456b86e321db18…` |
| Reminder | fluent | `clock_alarm_24_color.svg` | `4cf6f4f2da49821b…` |
| Researcher & Analyst | fluent | `book_search_24_regular.svg` | `5db23e6bd625a8ea…` |
| Routines | fluent | `calendar_clock_24_color.svg` | `039dd789f86972ac…` |
| Sales Qualification Agent | fluent | `person_star_24_regular.svg` | `20cfc785896832e7…` |
| SDKs & Azure Developer CLI | fluent | `window_dev_tools_24_regular.svg` | `6538e1786a6dbea2…` |
| Security Copilot | fluent | `shield_lock_24_regular.svg` | `66d9c6fbc9727448…` |
| Semantic ranker | fluent | `text_sort_ascending_24_regular.svg` | `001d644c5c9b4ec1…` |
| Sensitivity labels | fluent | `tag_24_regular.svg` | `71cd57f83a38f07c…` |
| Sentinel data lake | fluent | `database_search_24_regular.svg` | `027317bcd68e39a6…` |
| Server logic | fluent | `server_24_regular.svg` | `e4ce005325ed826c…` |
| Serverless GPUs | fluent | `developer_board_24_regular.svg` | `fcfe81971b4bc4aa…` |
| SharePoint | fluent | `document_folder_24_color.svg` | `c2c8af9f867de76d…` |
| SharePoint | fluent | `document_folder_24_color.svg` | `c2c8af9f867de76d…` |
| Shell | fluent | `window_console_20_regular.svg` | `6d198e13d313e592…` |
| Shortcuts | fluent | `link_24_regular.svg` | `a85da99fb6983ae4…` |
| Skills | fluent | `book_open_lightbulb_32_color.svg` | `ca7396a70975a334…` |
| Skills | fluent | `book_open_48_color.svg` | `9a561640f4f64254…` |
| Solution checker | fluent | `checkmark_circle_24_color.svg` | `c09068d0a97c4e8a…` |
| Solutions | fluent | `box_multiple_24_regular.svg` | `f781ac6fc9eb8fa0…` |
| Standard harness | fluent | `text_bullet_list_square_48_color.svg` | `b410fc59811d575c…` |
| Start (pre-loop) | fluent | `play_circle_24_regular.svg` | `389ec5a50d4b4369…` |
| Subagents | fluent | `people_list_24_color.svg` | `949c196627ae9e78…` |
| Task agents | fluent | `people_list_24_color.svg` | `949c196627ae9e78…` |
| Test & activity map | fluent | `history_24_color.svg` | `dadebeca949c8da3…` |
| Tool credentials | fluent | `lock_closed_24_color.svg` | `6999afc360ff03d2…` |
| Tool search | fluent | `text_bullet_list_square_sparkle_24_color.svg` | `679d712f97957381…` |
| Toolbox | fluent | `toolbox_32_color.svg` | `938cf67fa95e131d…` |
| Tools | fluent | `wrench_screwdriver_32_color.svg` | `61f4a4b383a30e2a…` |
| Uploaded files | fluent | `document_add_24_color.svg` | `67f5468645ca5c3d…` |
| User prompt submitted | fluent | `chat_24_color.svg` | `11464e1540d1110a…` |
| Vector & hybrid search | fluent | `arrow_split_24_regular.svg` | `d036f70451dd9ba5…` |
| Vector search in Cosmos DB | fluent | `data_scatter_24_regular.svg` | `f0e42512f4f6f63c…` |
| Voice Live API | fluent | `mic_sparkle_24_regular.svg` | `c7d9e472c24e909f…` |
| Voice-based prompt agents | fluent | `mic_48_color.svg` | `0f416b85cdf01ef2…` |
| Web & app channels | fluent | `phone_laptop_24_color.svg` | `0626bd7ff93e47e2…` |
| Web fetch | fluent | `arrow_square_down_24_color.svg` | `7c125ad4a90211dd…` |
| Web search | fluent | `globe_24_color.svg` | `cd82faf00572b673…` |
| Work IQ | fluent | `lightbulb_filament_48_color.svg` | `f5b3b931d8b42ea4…` |
| Work IQ | fluent | `lightbulb_filament_48_color.svg` | `f5b3b931d8b42ea4…` |
| Workflows | fluent | `arrow_clockwise_dashes_settings_48_color.svg` | `923aea0d705f42be…` |
| Workflows | fluent | `branch_fork_32_regular.svg` | `8e6dfd635cd3439d…` |
| Codespaces | octicons | `codespaces-24.svg` | `47a81ac7e782a1e9…` |
| Copilot code review | octicons | `git-pull-request-24.svg` | `a56ba81845813fb1…` |
| Copilot coding agent | octicons | `agent-24.svg` | `3bbded6865d85ceb…` |
| GitHub | octicons | `mark-github-24.svg` | `bce494189797623c…` |
| GitHub Actions | octicons | `workflow-24.svg` | `31d362f1d9058cc8…` |
| GitHub Advanced Security | octicons | `shield-check-24.svg` | `c3d8431670df4645…` |
| GitHub Copilot | octicons | `copilot-24.svg` | `eeafb3c2f333e04c…` |

Concept icons: 158 (Fluent), GitHub icons: 7 (Octicons).

Note: the Power BI icon comes from the Fabric pack; the Power Platform pack's Power BI icon is not used, so Power BI appears once.

## Diagrams (12)

1. End-to-End Enterprise AI Architecture
2. Microsoft Power Platform
3. Microsoft Foundry & Agentic AI
4. Microsoft Copilot Studio
5. Azure AI Services
6. Microsoft Fabric & Data Analytics
7. Azure Integration Services
8. Microsoft 365 & Copilot
9. Azure Cloud & Infrastructure
10. Security, Identity & Governance
11. DevOps, ALM & Developer Tools
12. Dynamics 365
