---
title: "Add a Talking Video Avatar to Your Foundry Agent in a Power Apps Code App"
description: "A step-by-step guide to giving a Microsoft Foundry agent a real-time video avatar inside a Power Apps code app, using Dataverse, Power Automate and Azure AI Speech, without putting a single key in the browser."
date: 2026-12-16
category: "Power Apps"
tags: ["Power Apps","Code Apps","Microsoft Foundry","Azure AI Speech","Power Automate","Dataverse"]
readingMinutes: 14
draft: false
cover: "/blog-images/add-video-avatar-foundry-agent-power-apps-code-app/video-poster.webp"
coverVideo: "/blog-images/add-video-avatar-foundry-agent-power-apps-code-app/EcoOps-Video-Call-Demo.mp4"
---

A chat panel connected to an agent is useful. But the first time I watched someone talk to a Foundry agent through a video avatar, ask a follow-up question, and cut it off halfway through an answer the way you'd interrupt a colleague, it felt like a different product. In this post I'll walk you through how I built exactly that inside a Power Apps code app: a face-to-face conversation with a Microsoft Foundry agent, using the Azure AI Speech real-time avatar.

I built this for EcoOps, a sustainability operations app I use for demos. It shows emissions, incidents and audits for a set of (fictional) oil and gas sites, and an agent in Foundry answers questions about that data. Everything in this guide comes from that build, including the parts that didn't work the first time.

The recording at the top of this page shows the finished result: I open the chat, start a face-to-face conversation, and ask Rowan about the incidents and risks across our sites. The answer also lands in the chat, so I can scroll back to it later.

## What you'll build

By the end you'll have a code app where the user can:

1. Type a question, or ask it with their voice, and get the agent's answer in a chat panel.
2. Press **Talk face to face** and have a spoken conversation with a realistic avatar that answers using the same Foundry agent.
3. Interrupt the avatar by simply talking, and end the conversation by saying something like "thanks, that's all".

![The EcoOps code app with the Ask EcoOps chat panel open next to the portfolio overview](/blog-images/add-video-avatar-foundry-agent-power-apps-code-app/01.webp)

The important design decision is that the browser never holds a key. Code apps run inside Power Apps, so the natural way to reach anything outside is through connectors, and that's what most of this design uses. The one exception is the avatar's video and audio. Those have to stream directly between the browser and Azure, so the app gets a short-lived token from a flow and uses that.

![Architecture: the code app talks to Dataverse, cloud flows call the Foundry agent and Azure AI Speech, and the avatar streams to the browser over WebRTC](/blog-images/add-video-avatar-foundry-agent-power-apps-code-app/02.webp)

Here's what each piece does:

- **Power Apps code app** (React and Vite). Holds the chat panel, the microphone, the video player and the Speech SDK.
- **Dataverse**. Two small tables act as a mailbox between the app and the flows: one for questions, one for Speech tokens.
- **Two Power Automate cloud flows**. One sends questions to the Foundry agent and writes the answer back. The other issues a Speech token for the avatar.
- **Microsoft Foundry agent**. Does the actual thinking, with its own tools and knowledge.
- **Azure AI Speech**. Renders the avatar and streams it to the browser over WebRTC.

## Before you start

You'll need:

1. **A Foundry project with an agent** you've already tested in the Foundry playground. Mine is a prompt agent with a Databricks Genie tool attached, but any agent works.
2. **An Azure AI Speech or Foundry (AI Services) resource on the S0 tier**, in a region that supports the real-time avatar. At the time of writing that includes West US 2, East US, East US 2, South Central US, West Europe, Sweden Central, North Europe, Southeast Asia and Central India. I used East US 2. The free tier doesn't support the avatar.
3. **A Power Platform environment with Dataverse** where code apps are turned on, and maker rights in it.
4. **Node.js 22 or later** on your machine.
5. **The Power Apps CLI** (`pa`). It ships with the `@microsoft/power-apps` npm package, which the code app template already includes.

> Check the [avatar regions list](https://learn.microsoft.com/azure/ai-services/speech-service/regions) before you create the Speech resource. Picking a region without avatar support is the easiest mistake to make here, and you won't find out until the session fails to start.

## Step 1: Create the code app

If you already have a code app, skip to step 2.

1. Download the Vite template into a new folder and install the packages:

   ```bash
   npx degit microsoft/PowerAppsCodeApps/templates/vite my-avatar-app
   cd my-avatar-app
   npm install
   ```

2. Connect the project to your environment. You'll find the environment ID in the maker portal URL, `make.powerapps.com/environments/<environment-id>/home`.

   ```bash
   npx pa app init -n "My Avatar App" -e <environment-id>
   ```

3. Build and publish once, just to prove the pipeline works before you add anything:

   ```bash
   npm run build
   npx pa app push
   ```

The push prints the URL of your app. Open it and make sure you see the template page.

## Step 2: Create the two Dataverse tables

The app never calls the agent or Speech directly. It writes a row, a flow picks it up, and the flow writes the result back into the same row. I like this pattern for two reasons. Agent answers can take 20 to 60 seconds when tools are involved, and a row doesn't care how long you take. And every question and answer ends up in Dataverse, which gives you chat history and feedback for free.

Create these two tables in a solution (I used a publisher prefix of `eco`; use your own).

**Agent question** (`eco_agentquestion`)

| Column | Type | What it holds |
|---|---|---|
| Question | Multiple lines of text | What the user asked |
| Answer | Multiple lines of text | The agent's reply, written by the flow |
| Status | Choice | Pending, Answered, Failed |
| Response ID | Text | The Foundry response ID, so follow-ups keep context |
| Previous response ID | Text | Set by the app for follow-up questions |
| Voice | Yes/No | True when the question came from the face-to-face conversation |
| Context | Multiple lines of text | Optional extra context from the app, such as which page is open |

**Speech token** (`eco_speechtoken`)

| Column | Type | What it holds |
|---|---|---|
| Name | Text | Primary column, any value |
| State | Text | Pending, Ready or Failed |
| Token | Multiple lines of text | The 10-minute Speech authorization token |
| Relay | Multiple lines of text | The TURN relay server and credentials, as JSON |
| Region | Text | For example `eastus2` |
| Error | Text | A friendly message if something failed |

Then add both tables to the app:

```bash
npx pa app add data-source --connector dataverse --table eco_agentquestion
npx pa app add data-source --connector dataverse --table eco_speechtoken
```

The CLI generates a typed model and service for each table under `src/generated`. You'll use `Eco_agentquestionsService` and `Eco_speechtokensService` from here on. Don't edit the generated files; regenerate them if the table changes.

## Step 3: Build the flow that issues Speech tokens

This flow is what keeps the Speech key out of the browser.

![Sequence: the code app creates a row, the flow requests a token and relay credentials from Azure AI Speech, writes them back, and the app reads and deletes the row](/blog-images/add-video-avatar-foundry-agent-power-apps-code-app/03.webp)

1. Create an automated cloud flow with the Dataverse trigger **When a row is added, modified or deleted**. Set the change type to **Added**, the table to **Speech tokens**, and the scope to **Organization**.
2. Add an **HTTP** action named `HTTP_Token`:
   - Method: `POST`
   - URI: `https://<region>.api.cognitive.microsoft.com/sts/v1.0/issueToken`
   - Headers: `Ocp-Apim-Subscription-Key` set to your Speech key, and `Content-Length` set to `0`
3. Add a second **HTTP** action named `HTTP_Relay`:
   - Method: `GET`
   - URI: `https://<region>.tts.speech.microsoft.com/cognitiveservices/avatar/relay/token/v1`
   - Headers: the same `Ocp-Apim-Subscription-Key`
4. Add **Update a row** on the Speech tokens table, using the row ID from the trigger:
   - State: `Ready`
   - Token: `@{body('HTTP_Token')}`
   - Relay: `@{string(body('HTTP_Relay'))}`
   - Region: your region, for example `eastus2`
5. Open **Settings** on both HTTP actions and turn on **Secure inputs** and **Secure outputs**. On the update action, turn on **Secure inputs**. Without this, anyone who can read the flow's run history can see your key and every token.
6. Wrap steps 2 to 4 in a **Scope** called Try. Add a second scope called Catch that runs only when Try fails or times out, and sets State to `Failed` with a friendly Error message. The app shows that message instead of waiting forever.

<aside class="article-callout article-callout-warning" role="note" aria-label="Warning">
<p class="article-callout-title"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>Warning: protect your Speech key</p>
<p>In my demo build the key lives in the HTTP headers with secure inputs turned on. For anything beyond a demo, keep the key in <strong>Azure Key Vault</strong> and read it with the Key Vault connector, or use a secret environment variable. Either way, the key never leaves the flow.</p>
</aside>

## Step 4: Build the flow that asks the Foundry agent

The second flow sends the question to your agent through the Foundry Responses API and writes the answer back.

1. Create an automated cloud flow with the Dataverse **Added** trigger on the **Agent questions** table.
2. Add a **Compose** action named `Base_body` that builds the request. This is where you point at the agent by name:

   ```json
   {
     "agent_reference": { "type": "agent_reference", "name": "<your-agent-name>" },
     "input": [
       {
         "type": "message",
         "role": "user",
         "content": "@{triggerOutputs()?['body/eco_question']}"
       }
     ],
     "background": true
   }
   ```

3. Add an **HTTP** action named `HTTP_Create` that posts it:
   - Method: `POST`
   - URI: `https://<your-resource>.services.ai.azure.com/api/projects/<your-project>/openai/v1/responses`
   - Headers: `api-key` set to your Foundry key, `Content-Type` set to `application/json`
   - Body: the Compose output. For follow-ups, add the previous response ID so the agent remembers the conversation:

   ```text
   @if(empty(triggerOutputs()?['body/eco_previousresponseid']),
       outputs('Base_body'),
       setProperty(outputs('Base_body'), 'previous_response_id', triggerOutputs()?['body/eco_previousresponseid']))
   ```

4. Because the request uses `background: true`, the API replies straight away with a response ID and a status of `queued`. Add a **Do until** loop that waits one second, calls `GET .../openai/v1/responses/<response-id>`, and stops when the status is no longer `queued` or `in_progress`. I set the limit to 120 iterations and a 10-minute timeout.
5. If your agent uses MCP tools that need approval, the status comes back as `needs_approval`, with `mcp_approval_request` items in the output. Inside the loop, filter those items and post them back as `mcp_approval_response` items with `"approve": true` and the same `previous_response_id`. Only auto-approve tools you trust; this is the same decision you'd make in the Foundry playground.
6. When the loop finishes, filter the output for items of type `message`, take the text of the last one, and update the row: Answer set to that text, Status set to Answered, Response ID set to the response ID. In a Catch scope, set Status to Failed.
7. Turn on **Secure inputs** for every HTTP action that carries the key.

One small addition makes a big difference for voice. When the Voice column is true, I append an instruction to the question before sending it:

```text
(Spoken conversation: reply in two to four short, natural spoken sentences.
No tables, lists, headings, markdown or emoji. Say numbers the way a person would.)
```

Without it, the avatar tries to read markdown tables out loud, and it's exactly as bad as you'd imagine.

At this point you can test the text side of the app on its own. Here's what an answer looks like in the EcoOps chat panel, with read aloud, copy and like or dislike buttons underneath:

![The Ask EcoOps panel showing an answer from the Foundry agent with a table and feedback buttons](/blog-images/add-video-avatar-foundry-agent-power-apps-code-app/04.webp)

## Step 5: Allow Azure Speech in the app's content security policy

This is the step that cost me the most time. Code apps run with a strict content security policy, and `connect-src` doesn't allow outside hosts by default. The Speech SDK opens a WebSocket to Azure to start the avatar, so until you allow it, the session fails with a blocked-connection error in the browser console.

1. Open the [Power Platform admin center](https://admin.powerplatform.microsoft.com).
2. Go to **Manage**, then **Environments**, and select your environment.
3. Select **Settings**, expand **Product**, and select **Privacy + Security**.
4. Find **Content security policy** and open the **App** tab. This tab is for code apps; the other tab is for canvas and model-driven apps.
5. Turn on **Configure directives**, and add these two sources to `connect-src`, using your Speech region:

   ```text
   wss://<region>.tts.speech.microsoft.com
   https://<region>.tts.speech.microsoft.com
   ```

6. Save. Give it a few minutes before you test.

You don't need to change anything for the video itself. The WebRTC stream doesn't go through `connect-src`.

## Step 6: Install the Speech SDK and start the avatar

Install the SDK in the code app:

```bash
npm install microsoft-cognitiveservices-speech-sdk
```

I load it with a dynamic `import()` so it doesn't slow down the app's first load. Only people who use voice download it.

### Get credentials from the flow

The app creates a token row, waits for the flow to fill it in, and then deletes the row. The token is valid for 10 minutes, so there's no reason to keep it in Dataverse.

```ts
import { Eco_speechtokensService } from '../generated/services/Eco_speechtokensService';

async function requestCredentials() {
  const created = await Eco_speechtokensService.create({ eco_name: 'Voice', eco_state: 'Pending' });
  const id = created.data.eco_speechtokenid;
  try {
    for (let i = 0; i < 45; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      const row = (await Eco_speechtokensService.get(id, {
        select: ['eco_state', 'eco_token', 'eco_relay', 'eco_region', 'eco_error'],
      })).data;
      if (row.eco_state === 'Ready') {
        return { token: row.eco_token, region: row.eco_region, relay: JSON.parse(row.eco_relay) };
      }
      if (row.eco_state === 'Failed') throw new Error(row.eco_error);
    }
    throw new Error('The voice service took too long to respond.');
  } finally {
    void Eco_speechtokensService.delete(id);
  }
}
```

### Connect the avatar over WebRTC

The relay credentials go into an `RTCPeerConnection`, and the SDK does the rest. I add a TCP 443 version of each relay address, because a lot of corporate networks block the UDP port WebRTC prefers. That one line fixed the avatar for everyone testing from an office network.

```ts
const sdk = await import('microsoft-cognitiveservices-speech-sdk');
const creds = await requestCredentials();

const speechConfig = sdk.SpeechConfig.fromAuthorizationToken(creds.token, creds.region);
speechConfig.speechSynthesisVoiceName = 'en-US-AndrewMultilingualNeural';

// Standard avatar "Rowan". Standard avatars like Rowan have no style, so it's an empty string.
const avatarConfig = new sdk.AvatarConfig('rowan', '', new sdk.AvatarVideoFormat());

const pc = new RTCPeerConnection({
  iceServers: [{
    urls: [
      ...creds.relay.Urls,
      ...creds.relay.Urls.map((u: string) => u.replace(/:3478.*$/, ':443?transport=tcp')),
    ],
    username: creds.relay.Username,
    credential: creds.relay.Password,
  }],
});

pc.ontrack = (e) => {
  const el = e.track.kind === 'video' ? videoRef.current : audioRef.current;
  if (el) { el.srcObject = e.streams[0]; void el.play(); }
};
pc.addTransceiver('video', { direction: 'sendrecv' });
pc.addTransceiver('audio', { direction: 'sendrecv' });

const synth = new sdk.AvatarSynthesizer(speechConfig, avatarConfig);
const result = await synth.startAvatarAsync(pc);
if (result.reason === sdk.ResultReason.Canceled) throw new Error(result.errorDetails);
```

After that, speaking is one line, and so is stopping:

```ts
await synth.speakTextAsync('Hi, I can answer questions about your sites.');
await synth.stopSpeakingAsync();
```

Two housekeeping rules:

1. **Refresh the token while the session is open.** It expires after 10 minutes, so I request a new one every 8 minutes and set `synth.authorizationToken` to it.
2. **Always close the session.** Call `synth.close()` and `pc.close()` when the user ends the conversation, closes the panel or leaves the page. The avatar is billed for every second it's connected.

### Don't show the video until it's actually playing

The avatar takes a while to start, so the user needs to know something is happening. I show a loading state with a running timer and keep the video hidden until the video element fires its `playing` event. Only then do I fade it in and play the greeting. Showing a black frame or playing audio over a frozen picture makes the whole thing feel broken, even when it isn't.

![The face-to-face dialog showing "Rowan is joining" with a timer while the avatar session starts](/blog-images/add-video-avatar-foundry-agent-power-apps-code-app/05.webp)

## Step 7: Turn it into a conversation

A talking avatar isn't a conversation yet. The loop I ended up with has four steps, and each one can be skipped or cut short.

![One conversation turn: listen, say a short filler, ask the agent, speak. Talking over the avatar stops it, and closing phrases skip the agent](/blog-images/add-video-avatar-foundry-agent-power-apps-code-app/06.webp)

### Listen

For speech-to-text I use the browser's Web Speech API (`SpeechRecognition`), which is free and quick. My first version sent the question the moment the user paused, which cut people off mid-thought. Now recognition runs continuously and the question is sent only after about 1.8 seconds of silence.

I ask for the microphone with echo cancellation and noise suppression turned on, and automatic gain turned off. Automatic gain makes quiet room noise look like speech, which matters a lot in the next part.

### Fill the silence

The agent can take several seconds to answer. Instead of the avatar just staring at the user, it says a short line like "Let me check that" or "One moment, I'm looking at the data" while the question goes through the flow. I rotate a few of these so it doesn't sound like a recording.

### Ask the agent

This is the same Dataverse row as the chat panel, with the Voice column set to true. The answer goes to the avatar and is also saved in the chat, so the user can scroll back later.

### Speak, and let the user interrupt

This was the hardest part to get right, and my first version didn't survive real testing. The obvious approach is to stop the avatar as soon as the speech recogniser hears words. The problem is that the microphone also hears the avatar. Echo cancellation removes most of it, but not all, so the avatar kept interrupting itself, or worse, answering its own sentences.

What finally worked is double-talk detection, the same idea speakerphones use:

1. Run the microphone through a Web Audio analyser, filtered to the voice band (roughly 250 Hz to 3.5 kHz).
2. Feed the avatar's own audio stream into a second analyser as a reference.
3. Learn how much of the avatar's sound leaks into the microphone. It's usually a small fraction after echo cancellation.
4. Count a frame as the user talking only when the microphone is clearly louder than the expected leak plus background noise.
5. If that adds up to about 300 milliseconds of talking within a short window, call `stopSpeakingAsync()` and go back to listening.

As a backup, if the transcript contains a clear stop word like "stop" or "wait", or several new words that aren't part of the answer, that also interrupts.

### Know when the user is done

The last bug I fixed was a funny one. I said "I got it, thank you", and the avatar replied "Sure, give me a second" and went off to ask the agent what I meant. Closing phrases and simple acknowledgements now skip the agent completely:

- "Thanks, that's all" or "Got it, thank you" gets a short goodbye, and the session closes, which also stops the billing.
- "Okay" or "Great" gets "Anything else you'd like to know?"

Neither one plays a filler or calls the agent.

## Step 8: Keep the cost under control

The real-time avatar is billed per minute while a session is connected, whether it's talking or not. At the time I built this, the standard avatar was around $0.50 per minute in East US 2. Check the [Speech pricing page](https://azure.microsoft.com/pricing/details/cognitive-services/speech-services/) for your region, because prices change.

What I put in place:

1. **Idle disconnect.** If nobody talks for 60 seconds, the session closes. A countdown appears for the last 15 seconds, so it never feels like the avatar just walked away.
2. **Close on goodbye**, as described above.
3. **The service's own limits.** Azure disconnects a real-time session after 5 minutes idle or 30 minutes connected, so a forgotten tab won't run all night. Your app should handle that disconnect gracefully.
4. **A budget alert** on the resource group, so I get an email well before the month gets expensive.

<aside class="article-callout article-callout-tip" role="note" aria-label="Tip">
<p class="article-callout-title"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V17h6v-.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2z"/></svg>Tip: answer based on each user's access level</p>
<p>This demo doesn't restrict answers by the signed-in user. Every question reaches the agent and Databricks with the same credentials, so everyone sees the same data. To make the agent answer only with what each user is allowed to see, add these steps:</p>
<ol>
<li><strong>Use one tenant.</strong> Keep Power Apps, Foundry and Databricks in the same Microsoft Entra tenant. Passing the user's identity doesn't work across tenants.</li>
<li><strong>Define access in the data.</strong> Create an Entra security group for each access level, and add Unity Catalog row filters in Databricks that use those groups.</li>
<li><strong>Pass the user's identity to Genie.</strong> In Foundry, set the Azure Databricks Genie tool to <strong>OAuth identity passthrough</strong>, and give users the <strong>Foundry Agent Consumer</strong> role on the project.</li>
<li><strong>Call the agent as the user.</strong> Replace the API key in the Ask agent flow with the user's own sign-in, for example a custom connector that uses Microsoft Entra ID.</li>
<li><strong>Test each role.</strong> Sign in as a user from each group and ask the same question. Each one should only see their own data.</li>
</ol>
</aside>

## What I learned along the way

**Expect 10 to 15 seconds to start.** Most of that is Azure starting the avatar session. Getting the token from the flow takes about five seconds, so I fetch it when the chat panel opens, not when the user presses the button. I also tried pre-connecting the avatar when the user hovers over **Talk face to face**. It saves a couple of seconds, but you pay for the minutes it's connected, so I hold a pre-connected session for two minutes at most.

**Standard avatars are the safe choice.** I tried several standard avatars and also one of the newer photo avatars. The photo avatar is still in preview, is only available in a few regions, started noticeably slower, and failed often enough that I went back to Rowan.

**Test on a real network.** The TCP 443 relay addition and the content security policy were both invisible on my home network and broke immediately on a corporate one.

**Keep the text answer.** People skim back through what the avatar said. Saving every spoken answer in the chat turned out to be one of the most appreciated details.

## Wrapping up

The avatar itself is about 60 lines of code. Most of the work is everything around it: keeping the key in a flow, getting through the content security policy, and making the conversation feel natural enough that people forget they're talking to a demo. If you already have a Foundry agent and a code app, you can have a first version talking in an afternoon. Getting it to listen properly takes longer, and that's the part that makes it feel real.

If you build one, I'd love to see it. Tell me which avatar you picked and how long yours takes to start.
