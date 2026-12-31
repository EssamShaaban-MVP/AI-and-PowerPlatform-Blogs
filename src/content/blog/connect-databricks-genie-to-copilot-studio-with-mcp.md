---
title: "Connect Databricks Genie to Copilot Studio with MCP"
description: "Add the Azure Databricks Genie tool to a Copilot Studio agent in nine simple steps, then check that Copilot Studio and Genie give the same answer."
date: 2026-12-30
category: "Copilot Studio"
tags: ["Copilot Studio","Azure Databricks","Databricks Genie","MCP","Agents","Data"]
readingMinutes: 6
draft: false
coverCardOnly: true
cover: "/blog-images/connect-databricks-genie-to-copilot-studio-with-mcp/flow-cover-3.webp"
---

If you can already ask Genie a question in Azure Databricks, you can ask it from Copilot Studio too. This guide shows you how to add the [Azure Databricks Genie tool](https://learn.microsoft.com/en-us/azure/databricks/integrations/msft-power-platform/copilot-studio) using the Model Context Protocol (MCP), then check that both answers match.

## How it works

You ask a question in Copilot Studio. Your agent passes it to Genie through an MCP tool. Genie writes a read-only query, runs it on your SQL warehouse and sends the answer back. Each person only sees data they are allowed to see in Databricks. Follow the numbers in the picture below: 1 to 6 is your question going out, 7 to 12 is the answer coming back.

<section class="aip-arch lg-card"><header><img class="aip-logo" src="/tech-icons/copilot-studio.svg" alt="" width="48" height="48" loading="lazy"><div><b>Copilot Studio to Databricks Genie</b><span>The whole trip in 12 steps</span></div><a href="https://learn.microsoft.com/en-us/azure/databricks/genie-agents/best-practices">Genie best practices ↗</a></header><div class="gf"><div class="gf-legend"><span class="o"><i></i>Steps 1 to 6: your question goes out</span><span class="r"><i></i>Steps 7 to 12: the answer comes back</span></div><div class="gf-lane gf-o"><div class="gf-c"><i>1</i><span>You type a question</span></div><div class="gf-c"><i>2</i><span>The agent chooses the Genie tool</span></div><div class="gf-c"><i>3</i><span>The tool sends it, as you (OAuth) or as the service principal</span></div><div class="gf-c"><i>4</i><span>Genie turns it into SQL</span></div><div class="gf-c"><i>5</i><span>The warehouse runs a read-only query</span></div><div class="gf-c"><i>6</i><span>The data access is checked</span></div></div><div class="gf-nodes"><div class="gf-node"><img src="/tech-icons/person.svg" alt="" width="44" height="44" loading="lazy"><strong>You</strong><span class="gf-m"><b>1.</b> You type a question<br><b>12.</b> You read the answer</span></div><div class="gf-node gf-hl"><img src="/tech-icons/copilot-studio.svg" alt="" width="44" height="44" loading="lazy"><strong>Copilot Studio agent</strong><span class="gf-m"><b>2.</b> The agent chooses the Genie tool<br><b>11.</b> The agent writes the reply</span></div><div class="gf-node"><img src="/tech-icons/mcp.svg" alt="" width="44" height="44" loading="lazy"><strong>Azure Databricks Genie MCP</strong><span class="gf-m"><b>3.</b> The tool sends it, signed in as you<br><b>10.</b> The tool returns the answer</span></div><div class="gf-node"><img src="/logos/databricks.svg" alt="" width="44" height="44" loading="lazy"><strong>Genie Agent (or Genie One)</strong><span class="gf-m"><b>4.</b> Genie turns it into SQL<br><b>9.</b> Genie adds a summary and the SQL</span></div><div class="gf-node"><img src="/logos/databricks.svg" alt="" width="44" height="44" loading="lazy"><strong>SQL warehouse</strong><span class="gf-m"><b>5.</b> The warehouse runs a read-only query<br><b>8.</b> The warehouse returns the result</span></div><div class="gf-node"><img src="/logos/databricks.svg" alt="" width="44" height="44" loading="lazy"><strong>Unity Catalog tables</strong><span class="gf-m"><b>6.</b> Your access is checked<br><b>7.</b> Only the rows you may see</span></div></div><div class="gf-lane gf-r"><div class="gf-c"><i>12</i><span>You read the answer</span></div><div class="gf-c"><i>11</i><span>The agent writes the reply</span></div><div class="gf-c"><i>10</i><span>The tool returns the answer</span></div><div class="gf-c"><i>9</i><span>Genie adds a summary and the SQL</span></div><div class="gf-c"><i>8</i><span>The warehouse returns the result</span></div><div class="gf-c"><i>7</i><span>Only the rows you may see</span></div></div></div><div class="aip-tips"><small>Best practices</small><ol><li>Start small. Give each Genie Agent one topic and audience, a few well-described tables (Databricks suggests five or fewer), and example SQL for tricky questions.</li><li>Sign people in as themselves. With OAuth, Unity Catalog checks each person's own access and applies their row filters and column masks. A service principal connection is shared, so everyone who uses the agent gets what the principal can reach. Use it only across tenants, and limit what it can reach.</li><li>Share the Genie Agent with the intended users only. They need SELECT on every attached table, or they can't ask questions.</li><li>Keep the tool list short and add the Azure Databricks connector to a Business data policy, so its data can't flow to connectors in other groups.</li><li>Test, then watch. Add benchmark questions in Genie, compare Copilot Studio's activity trace with Genie's answer, and review Query History after you publish.</li></ol></div></section>

## Before you start

You need three things:

- **The premium connector.** Check that your environment allows the Azure Databricks premium connector.
- **Databricks access.** Databricks SQL access, and **CAN USE** on a pro or serverless SQL warehouse.
- **Managed MCP Servers turned on.** Ask your admin to check that it is enabled under [Previews](https://learn.microsoft.com/en-us/azure/databricks/admin/workspace-settings/manage-previews). The [Genie Agent MCP endpoint](https://learn.microsoft.com/en-us/azure/databricks/agents/mcp-tools/built-in-mcp-services) is in public preview.

> **Good to know:** Databricks now recommends the [Genie One MCP](https://learn.microsoft.com/en-us/azure/databricks/agents/mcp-tools/built-in-mcp-services) for new natural-language analytics across a workspace. This guide uses the Genie Agent MCP, which answers questions about one curated Genie Agent and is in public preview. Its calls are not governed by Unity Gateway, so there are no gateway grants, policies or tracing for them. Access is controlled by the permissions on the Genie Agent and its data.

## Step 1. Choose your Genie Agent

1. In Azure Databricks, open [Genie Agents](https://learn.microsoft.com/en-us/azure/databricks/genie-agents/set-up) and select your agent. To create one, select **New**, choose your tables or views, and select **Create**.
2. Note the agent's name. You can also copy its ID from **Settings**.
3. Ask a question you can verify. Save the question and answer for Step 8.

> **Tip:** When you create an agent, Genie Code opens automatically. It reads your data and suggests descriptions and example queries. Review them and keep the ones that fit. You can also ask Genie Code in plain words to create or improve an agent, for example "Create a Genie agent for our sales team that answers questions about weekly revenue by region." A better-described agent gives Copilot Studio better answers. See [Create and manage a Genie Agent](https://learn.microsoft.com/en-us/azure/databricks/genie-agents/set-up#set-up-an-agent-with-genie-code).

## Step 2. Find your warehouse details

1. Select **SQL Warehouses** and open your warehouse.
2. Select [Connection details](https://learn.microsoft.com/en-us/azure/databricks/integrations/compute-details). Keep this tab open. You'll need the **Server hostname**, **Workspace ID**, and **HTTP path** in Step 5.

![The warehouse Connection details tab with the Server hostname, Workspace ID and HTTP path fields](/blog-images/connect-databricks-genie-to-copilot-studio-with-mcp/01.webp)

*Use the copy icons to avoid typing the values by hand.*

## Step 3. Open your agent in Copilot Studio

1. Open **Copilot Studio** in a new tab and select your environment.
2. Open an existing agent or select [Agents → New agent](https://learn.microsoft.com/en-us/microsoft-copilot-studio/agents-experience/build-new-agent). If you're creating an agent, enter a name, describe its purpose under **Instructions**, and select **Save**.
3. Select **Build**.

## Step 4. Add the Azure Databricks Genie tool

1. In the right pane, select the **+** next to **Tools**.
2. In **Add a tool**, select the [MCP tab](https://learn.microsoft.com/en-us/microsoft-copilot-studio/agents-experience/tools-add-mcp-server) and search for **Azure Databricks**.
3. Select **Azure Databricks Genie** in the search results.

![The Add a tool window with the MCP tab selected and Azure Databricks Genie in the results](/blog-images/connect-databricks-genie-to-copilot-studio-with-mcp/02.webp)

*Choose the search result. You don't need the Add button beside the search box.*

4. On the next screen, check that **MCP server** appears under **Azure Databricks**. Select **Add** in the upper-right corner.

![The server details page showing Azure Databricks as an MCP server with an Add button](/blog-images/connect-databricks-genie-to-copilot-studio-with-mcp/03.webp)

*The server details page uses the shorter name Azure Databricks.*

**Already have a connection?** Select it. If **Configure the server** opens, skip to Step 6.

## Step 5. Connect to Azure Databricks

In the connection window, choose how to sign in. The screenshot shows **OAuth Connection**.

- **Same Microsoft Entra tenant.** Select **OAuth Connection** to let each user sign in with their own account.
- **Different tenants.** Follow the [service principal setup steps](https://learn.microsoft.com/en-us/azure/databricks/integrations/msft-power-platform/setup). Select **Service Principal Connection** and enter the client ID, client secret, and tenant. Check what the service principal can access before you share the agent.

> **Which identity runs the query?** With OAuth, each person's own Databricks access applies. With a service principal, the connection is shared with everyone who uses the agent, so they all get what the service principal can reach, not their own access.

![The Azure Databricks connection form with display name, authentication type, server hostname, HTTP path and workspace ID](/blog-images/connect-databricks-genie-to-copilot-studio-with-mcp/04.webp)

*Enter the three values from the warehouse you opened in Step 2.*

### Fill in the connection form

| Field | What to enter |
| --- | --- |
| **Display name** | Optional. Choose a name you'll recognize later. |
| **Server Hostname** | Copy **Server hostname**. Leave out `https://` and any path. |
| **HTTP Path without ?o=** | Copy **HTTP path**. It starts with `/sql/1.0/warehouses/`. Remove `?o=` and anything after it, if present. |
| **Workspace ID** | Copy the numeric **Workspace ID**. You'll choose the Genie Agent in the next step. |

Select **Create**. If prompted, sign in with your Databricks account.

**If the form doesn't open,** go to **Power Apps** or **Power Automate** in the same environment. Select **More → Connections → New connection**, then choose [Azure Databricks](https://learn.microsoft.com/en-us/connectors/databricks/). Create the connection and return to Copilot Studio to select it.

## Step 6. Select the Genie Space ID

Databricks now calls Genie Spaces **Genie Agents**. The connector still uses the name **Genie Space ID** for the agent you chose in Step 1.

1. In **Configure the server**, open the **Genie Space ID** list.
2. Select your Genie Agent by name. If you copied its ID, you can select **Enter custom value** and paste it instead.

![The Configure the server window with the Genie Space ID list open](/blog-images/connect-databricks-genie-to-copilot-studio-with-mcp/05.webp)

*Choose the Genie Agent that answered your question in Step 1.*

3. Select **Add** at the bottom of the window.
4. Return to **Build**. In the right pane, check that **Azure Databricks Genie** appears under **Tools**.

![The Tools section of the agent with Azure Databricks Genie added](/blog-images/connect-databricks-genie-to-copilot-studio-with-mcp/06.webp)

*Select Azure Databricks Genie to open its settings.*

**Can't find your Genie Agent?** Check that you're connected to the right workspace and that your account can open the agent in Databricks.

## Step 7. Check the tool and add instructions

1. Under **Tools**, select **Azure Databricks Genie**.
2. In **Edit tool**, look for a green check next to **Connection**. If each user signs in with OAuth, set **Authentication** to **End user account**.

![The Edit tool window showing the connection and the Authentication setting set to End user account](/blog-images/connect-databricks-genie-to-copilot-studio-with-mcp/07.webp)

*Check which account the tool uses before sharing the agent.*

3. Select **Inputs** and confirm the **Genie Space ID**.
4. On the **Tools** tab, review the [tool permissions](https://learn.microsoft.com/en-us/microsoft-copilot-studio/agents-experience/tools-manage). If you turn off **Allow all**, keep the tools that submit a question and check its status enabled.
5. Select **Done** if you made changes.

### Tell the agent how to use Genie

Genie may need a few seconds to answer. The instructions below tell Copilot Studio to wait for the original request instead of sending the question again.

On **Build**, open **Instructions**. Paste the text below, replace the words in brackets with a short description of your data, and select **Save**.

> Use Azure Databricks Genie to answer questions about [your data]. Ask for clarification when you need more information.
>
> If the answer is pending, use the polling tool with the returned conversation_id and message_id. Check the same request until it finishes, fails, or times out.
>
> For follow-up questions, keep the relevant dates and filters. Use the same Genie conversation when possible.
>
> Answer only from the result. If no records match, say so. If you can't retrieve the data, explain what went wrong.

## Step 8. Test the connection

1. Select **Preview**, turn on **Debug mode**, and sign in if prompted.
2. Ask the same question you asked Genie in Step 1. Use the same account and filters.
3. In the [activity trace](https://learn.microsoft.com/en-us/microsoft-copilot-studio/agents-experience/authoring-activity-trace), select the Genie tool call. Compare its result with the answer you saved.

If the answers differ, check the [query and result in Genie](https://learn.microsoft.com/en-us/azure/databricks/genie-agents/monitor) first. If Genie returned the right data, review the instructions in Copilot Studio.

## Step 9. Publish and check access

1. In Databricks, open the Genie Agent and select **Share**. Check that the intended users can run it and have [access to the data](https://learn.microsoft.com/en-us/azure/databricks/genie-agents/concepts).
2. In Copilot Studio, select [Publish](https://learn.microsoft.com/en-us/microsoft-copilot-studio/agents-experience/publication-publish-agent). Choose your channel and select **Publish** again.
3. Select [Share](https://learn.microsoft.com/en-us/microsoft-copilot-studio/agents-experience/authoring-share-agent) and add a small group of users. For OAuth, ask a second user to sign in and check their identity in [Databricks Query History](https://learn.microsoft.com/en-us/azure/databricks/sql/user/queries/query-history).

Check which identity the agent runs as. With OAuth, each person only sees their own data. With a service principal, share the agent only with people who may see everything the principal can see.

Before sharing more widely, test with an account that lacks access to the data. It should receive no restricted results.

## Final result

Here's the published agent in **Preview**. When asked to summarize publications over time, it grouped 12 publications by year, from 2021 to 2026.

![The published agent in Preview answering a follow-up question with publications grouped by year](/blog-images/connect-databricks-genie-to-copilot-studio-with-mcp/08.webp)

*The published agent answers a follow-up question in the same conversation.*
