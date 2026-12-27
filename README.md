# Twiggy Genie

India AI Open · AI Engineer Build · simulated food ordering

- App https://twiggy-genie-alen.vercel.app
- MCP https://twiggy-genie-alen.vercel.app/mcp
- [Design](ARCHITECTURE.md) · [Tests and limitations](RUBRIC.md) · [Walkthrough](WALKTHROUGH.md)

## Hosted release · 27 December · 70c582d

The unchanged baseline returned 36/40, zero recorded violations, 3.925 mean tools, 888.975 ms mean latency and one valid native call at USD 0. In a separate strict test the first run emitted two native proposals but no options on turn two. Cause unresolved. On retry hosted native calls passed two consecutive requests on one fresh account. The first asked for spicy train food within ₹365 and the second asked for mild food within ₹315. Both excluded peanuts. Each response contained a validated native search proposal, an executed search and checked vegetarian results. These were two explicit turns, not evidence of unlimited conversational memory. Run node tests/hosted.mjs with REQUIRE_MODEL=1 and EVAL_TARGET set to the live app.

AI-assisted troubleshooting identified a provider timeout and a 200-token response with no function call. The final free route checks pricing before use, caps output at 1,800 tokens and limits proposals to five filters. Fallback remains active during outages or quota exhaustion.

## Earlier live evaluation · cf59724

Try a fresh Bengaluru vegetarian account with peanut excluded. Order Pani Puri, then type “Make it two, keep it under ₹150, and actually I am allergic to gluten.” The original line stays visible for removal. Check the revised exclusions, budget and review warning. The previous approval is invalid even through a different client. See WALKTHROUGH.md for a second scenario with a feasible replacement.

|Live run|Passed|Recorded violations|Mean tools|Mean ms|p95 ms|Model responses / native calls|Inference USD|
|---|---:|---:|---:|---:|---:|---:|---:|
|Unchanged baseline|36/40|0|3.925|863.125|1361|1 / 0|0|
|Original profiles|36/40|0|3.925|828.425|1264|1 / 0|0|
|Consent protocol|40/40|0|4.5|984.825|2450|1 / 0|0|

The first two runs miss 5, 15, 29 and 34. The last run tests handling with a feasible high-value profile, three explicit substitute choices and one safe stop. It does not show 40 exact orders. Hosted semantic retrieval uses MiniLM. At that point native calls had only passed locally. Cost is recorded inference spend. See evidence.json for the earlier 39/40 regression and RUBRIC.md for the fix.

AI assistance on 27 December included implementing cart limits, swap handling and the diagnostic price floor, writing tests, running deployment checks and drafting documentation. The entrant is responsible for review and explanation.

## Try it

Create a fresh test login with any unique @example.test address, a new disposable password of at least 10 characters and a fictional delivery address. No mailbox is required. Sign out and sign back in with the same credentials. Avoid shared test credentials because they share order history.

Choose Bengaluru, vegetarian, peanut allergy, budget ₹300. Try “Order spicy Pani Puri under ₹300 in 30 minutes, no peanuts, I'm vegetarian”. Review the proposed item. Say “make it two” or “isko do kar do”. The measured total was ₹184. Confirm only after checking the revised quote. Follow the simulated delivery in chat. A second account can use an Invite a friend link before you confirm. Voice input fills the text box for review. Browser speech services may require permission and network access. Type if unavailable.

## Reproduce on Windows x64

Use Node 26, npm, Chrome and an authorized copy of Twiggy Genie v1. Extract the organiser folder into private/twiggy_genie_v1 with restaurants.json, dishes.json and intents.json directly inside. Alternatively set TWIGGY_DATA. The organiser README allows seeding for this task. I found no explicit grant to redistribute the raw dataset. It is excluded. The importer requires unique IDs, a fresh empty catalogue, 120 restaurants, 3,000 dishes and 40 intents.

```powershell
npm ci
npm run db -- --local
npm run seed
npm run build
npm run start:local
```

The local bootstrap generates private/test.env and .env.local on first run. It starts PostgreSQL on loopback port 55188 with separate twiggy_test and twiggy_official databases. Repeat the db command after a restart. Seed once. Open http://127.0.0.1:3189. For another platform create an empty PostgreSQL database, copy .env.example to .env.local, fill DATABASE_URL and use npm run db without --local. Keep APP_ORIGIN identical to the URL used by the browser. For development run node scripts/encoder.mjs before npm run dev. The build automatically downloads and verifies the encoder and vocabulary. For offline builds pre-stage them under encoder/ as specified by scripts/encoder.mjs.

Ollama on loopback provides native tool calls for free-form queries. Install it and run `ollama pull llama3.1:8b-instruct-q4_K_S` before the local model tests. If unavailable the app uses a local quantized sentence encoder. Production supports an optional server-only OPENROUTER_API_KEY for liquid/lfm-3-1.7b:free, with a zero-price check and no paid route. It limits remote inference to six requests per user per minute and 45 per day across users. Semantic inference is capped at 20 per user per minute. Signup/login each allow 24 per IP per minute and eval tokens 120, with a combined daily limit of 2,000. Do not enter personal or sensitive information in chat.

## MCP from a separate client

```powershell
$base='https://twiggy-genie-alen.vercel.app'
$profile=@{diet='veg';allergens=@('peanut');city='Bengaluru';budget=500} | ConvertTo-Json
$token=(Invoke-RestMethod -Method Post -Uri "$base/api/eval/token" -ContentType application/json -Body $profile).token
```

POST /api/eval/token accepts veg, jain, eggetarian or nonveg and returns a fresh token. Set the client to Streamable HTTP, URL $base/mcp and Authorization header Bearer followed by a space and that token. Never put it in the URL. POST is stateless. tests/remote.ts demonstrates a real SDK session. Tool inputs and structured outputs are in src/tools.ts.

1. search_restaurants accepts cuisine, veg, diet, allergens, min_rating, max_price, max_eta, query, city, spice bounds and limit. get_menu takes restaurant_id plus filters.
2. add_to_cart takes dish_id, quantity, optional operation (add, set, remove, swap), replace_id, expected_revision and constraints. view_cart takes an empty object.
3. preview_order takes an empty object. Display the quote and wait for explicit approval. Call place_order with confirmation_id within five minutes. For EXTRA_CONFIRMATION_REQUIRED show the amount, wait again and use the replacement ID with confirm_high_value true.
4. track_order and cancel_order take order_id.

## Run the tests

Run npm run start:test in another shell on port 3188 for npm run regression. Only that independent suite uses the isolated fixture DB. For public checks use the following from a fresh PowerShell in the project. All commerce is simulated. These commands create test users and orders.

```powershell
$env:EVAL_TARGET=$env:BROWSER_TARGET=$env:REMOTE_TARGET='https://twiggy-genie-alen.vercel.app'
$env:REMOTE_CITY='Bengaluru'
npm run remote
npm run browser
npm run additional
npm run guards
npm run audit:data
npm run policy
npm run safety
npm run late-allergy
npm run group:browser
npm run phrases
$env:CHECK_ENCODER='1'
npm run bonus
npm run eval
npm run profiles
npm run protocol
npm run audit:history
```

Run sequentially and wait a minute between large batches if using one IP. Rate limits remain enabled. HTTP 429 means the run needs to be repeated after the window resets. The baseline exits nonzero on any unsatisfied task. Run the protocol separately. Pass numeric IDs after -- to focus any scorer. Reports accumulate under private/reports. For the native model test in a separate local shell leave EVAL_TARGET and CHECK_ENCODER unset, set REQUIRE_MODEL=1 and run npm run bonus. See RUBRIC.md for the public model distinction.

## Earlier results

Public results rechecked on 25 December 2026. The unchanged script is our baseline harness against official inputs, not an organizer score. A pass can mean a correct question, refusal or alternative. Latency includes token creation and follow-up turns.

|Run|Passed|Recorded violations|Mean tools|Mean ms|Model responses / native tool calls|Inference USD|
|---|---:|---:|---:|---:|---:|---:|
|Prior local baseline|36/40|0|3.55|594.525|1 / 1|0|
|Public baseline|36/40|0|3.55|825.925|1 / 0|0|
|Original profiles incl. ₹400|36/40|0|3.55|827.05|1 / 0|0|
|Public consent protocol|40/40|0|4.025|976.05|1 / 0|0|
|Local independent regression|6/6|0|3.833|10340|see separate model tests|0|

Public samples invoked MiniLM once per suite. The remaining requests used catalogue resolution or dialogue state. Native calls were observed locally with Ollama. Costs exclude local power and infrastructure. Only the supplemental consent protocol changes the high-value precondition and adds opt-in turns. No exact fulfilment is credited for an infeasible request. The original profiles and baseline both retain four unmet expectations.

- 5. The original JSON explicitly sets ₹400. The old baseline applies ₹500 throughout. Neither ceiling permits the expected checkout above ₹2,000. npm run profiles preserves supplied budgets. Pune also lacks the requested paneer biryani. A separate ₹5,000 test profile accepted ten Chilli Paneer portions for ₹3,410 and approved twice.
- 15 and 29. No local chicken biryani match. The script explicitly selected two Chicken Kathi Rolls at ₹342 and ₹272 respectively after checking that the original cart was untouched.
- 34. No eligible Hyderabad dish fit ₹150. The cheapest was ₹184. The cart stayed empty and Genie asked what to change.

The public baseline reports 17 previews, 15 alternative offers and eight questions. It does not represent 36 completed orders. The scripts are imperfect proxies. Hidden tasks and interview scores are unknown.

### Additional evidence

The live cart audit improved from 6/14 to 14/14. An expanded, separate set of 50 paraphrases around Pani Puri improved from 49/50 to 50/50. These are focused safety and intent checks, independent of the organiser scoring harness. See tests/phrases.mjs and tests/cart-safety.mjs for exact expectations. A two-context Chrome test exercised a guest addition and a fresh host review. Physical speech remains unverified. MiniLM has no native function-calling output. To verify hosted function calling after provisioning, unset CHECK_ENCODER and run npm run bonus with REQUIRE_MODEL=1 and EVAL_TARGET set to the public URL. This fails if the fallback is used.

## AI use and attribution

Codex assisted substantially with the implementation, SQL, interface, debugging, test design, running commands, release and documentation. This includes generating code and revising the evaluation harness. The unchanged scorer remains available. Review the code and test evidence before presenting. The runtime uses application logic for authorization and order state. Model outputs are advisory. No contestant implementation was imported.

The semantic encoder uses the Apache-2.0 Xenova ONNX conversion of sentence-transformers/all-MiniLM-L6-v2, pinned by revision and hashes in scripts/encoder.mjs. See https://huggingface.co/Xenova/all-MiniLM-L6-v2 and https://www.apache.org/licenses/LICENSE-2.0 . The public Git source excludes weights.

## Hosting

The private build uses Vercel Hobby with the canonical APP_ORIGIN, server-side DATABASE_URL and DB_CA, and a dedicated Supabase Free database. Never deploy local env files. No payment integrations. For a fresh hosted DB apply schema.sql, deny public table access, grant the backend role only the needed permissions and seed through a trusted connection. Use a TLS-verified connection. Confirm fresh-browser access, cities and the remote SDK after any deployment. Review quotas and real usage at least weekly through 31 January 2027. Supabase can pause inactive free projects after one week. Restore through its dashboard if paused. Hobby quota exhaustion can interrupt service. No future availability guarantee.
