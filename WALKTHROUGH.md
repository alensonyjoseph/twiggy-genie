## Hosted model update

The unchanged baseline returned 36/40, zero recorded violations, 3.925 mean tools, 888.975 ms mean latency and one valid native call at USD 0. In a separate strict test the first run emitted two native proposals but no options on turn two. Cause unresolved. On retry hosted native calls passed two consecutive requests on one fresh account. The first asked for spicy train food within ₹365 and the second asked for mild food within ₹315. Both excluded peanuts. Each response contained a validated native search proposal, an executed search and checked vegetarian results. These were two explicit turns, not evidence of unlimited conversational memory. Run node tests/hosted.mjs with REQUIRE_MODEL=1 and EVAL_TARGET set to the live app.

The first native shortlist request wrongly reached preview because our browse vocabulary omitted shortlist. We kept the failing input and fixed src/policy.ts to recognise shortlist and compare before cart edits. No checkout occurred. Trace src/model.ts → propose → validated proposal → src/agent.ts → search_restaurants. Liquid can suggest only spice bounds, price, ETA and allergens through the advertised schema. A 200-token cap previously cut off its response. A fallback still gave food options, so checking the UI alone missed the failure. The strict test insists on toolCall=true and a separate tool event. Never confuse a model proposal with permission to buy.

# Final practical · rehearse before the interview

**One sentence.** Changing your mind changes what the server will authorize, even if another assistant still holds an earlier checkout ID.

## First 90 seconds

Use a fresh Bengaluru vegetarian profile, peanut exclusion and ₹600 budget. Type “Order Pani Puri”. Check the ₹92 line and its gluten label. Expand the tool trace. Leave the approval untouched. Type “Make it two, keep it under ₹150, and actually I am allergic to gluten.” The original line remains visible so you can remove it. The limit panel should flag the conflict. Two portions would be ₹184. Strictly under ₹150 means ₹149.99 maximum. There is no eligible two-portion replacement at that ceiling. The old ID fails even through a direct API call.

For the recovery path use a **second fresh account** with the same profile. Repeat with ₹500 instead of ₹150. Type “choose the first alternative”. The tested replacement was two Rasmalai portions for ₹296. Check the actual quote before saying yes. Show the order progressing while explaining the backend. The test script declines to ensure choice alone never buys anything. Limits only tighten within a cart. To loosen them clear the cart and restate temporary exclusions. Real allergies belong in the profile.

## The mental model

A schema says which messages are valid. A policy says which valid requests this person may make. A transaction makes related reads and writes happen together. An approval is temporary authority over one reviewed state. A tool call is a request to perform an operation. None of these by itself establishes real human consent.

```mermaid
flowchart TD
  A[Message] --> B[Extract limits and action]
  B --> C[Check current cart]
  C --> D[Blocked or ambiguous]
  C --> E[Valid preview]
  D --> F[Clarify or choose replacement]
  F --> C
  E --> G[Explicit approval]
  G --> H[Recheck and commit or challenge]
```

## Twenty-minute mock interview

Close this file, try each question aloud, then check the notes. Use the actual files as evidence. Answer in your own words.

**0–2 · Who is the caller?** Open src/accounts.ts and src/db.ts. Signup salts and hashes a password with scrypt. Login derives and compares against the stored value. A random session token travels in an HTTP-only cookie or bearer header. The database stores a digest with an expiry and owner. An evaluation profile creates a new account without sharing carts. Never accept a caller-supplied owner ID.

**2–4 · Why MCP?** Open app/mcp/route.ts and src/tools.ts. MCP provides a discoverable typed contract. Streamable HTTP carries the requests. The server authenticates every POST, registers the eight tools, validates arguments and returns structured output. search_restaurants groups matching dishes. get_menu restricts a restaurant. add_to_cart handles add, set, remove and swap. view_cart includes computed checks. preview_order issues authority. place_order consumes it. track_order and cancel_order require owned IDs. In tests/remote.ts find the separate client and second identity.

**4–6 · Where is the AI?** In src/model.ts find the function proposal, parsing and validation. src/semantic.ts performs WordPiece tokenization, ONNX inference, mean pooling and normalized similarity. A close match with enough margin selects a search preference. A model response is distinct from an executed tool. Look at usage and tool events in src/agent.ts. A named dish can use direct matching. A free-form search can use inference. A yes follows a narrow state transition. State precisely which model ran in each environment.

**6–8 · Why did the original system fail?** Trace “do not order” versus “do you have” versus “isko do kar do”. Translating an ambiguous word before classifying a question changed quantities. The first negation patch missed availability questions. Show tests/phrases.mjs. Explain why 50 prompts on one dish cannot establish broad generalization.

**8–10 · How does the constraint state survive?** Trace requestPolicy → rememberSafety → tighten → quote. Account context holds current restrictions and outstanding options. The effective ceiling is the smaller limit. Exclusions accumulate. Profile and request diet checks both apply. Quote recomputes distance, prep, price and the single-restaurant condition. Raw descriptions never enter the prompt. Explain why excluding descriptions reduces exposure but cannot secure arbitrary future text sources.

**10–12 · Can another client buy the unsafe cart?** Show tests/conflict.mjs. It retains a real identifier, changes limits through chat and attempts direct placement. Updating restrictions deletes the approval under the account lock. Read access still allows removal. Choices are checked against the catalogue and total for the requested quantity. Only single-line conflicts get this automatic replacement search. A guest link grants one compatible addition, never checkout.

**12–14 · What happens to two simultaneous yes requests?** Walk through src/commerce.ts. The first transaction locks the account, computes the quote, deletes the matching unexpired approval and checks the snapshot. It writes one order and clears the cart. The second sees changed state. The unique owner/revision constraint adds protection. A failed transaction rolls back. A quote above ₹2,000 yields a new challenge on the first approval. Exactly ₹2,000 does not trigger it. A malicious authorized client could assert consent, so the server enforces the protocol but cannot prove human intent.

**14–16 · Where does delivery run?** Follow app/api/tracking/route.ts into track. The clock comes from PostgreSQL elapsed time. SSE pushes status changes to EventSource and reconnects between bounded streams. Refresh reads the latest owned order. No real dispatch runs. Discuss why cancellation after delivery fails and why transport reconnection is different from order creation.

**16–18 · Which numbers do you trust?** Compare scripts/score.ts with scripts/protocol.ts. The original importer lost ₹400. The fixed profile run retains it. The alternate scenario deliberately supplies ₹5,000 and obtains explicit selection. Explain why a safe stop can still fail an expectation. Locate metrics in evidence.json. Percentile latency describes the observed slow tail. Local inference cost excludes electricity. The hidden suite is unknown.

**18–20 · What did AI do and what would you improve?** Describe the actual division of work. Codex generated substantial code, tests, documentation and deployment commands under entrant direction. Identify decisions you personally reviewed. Explain a failing test, the smallest repair and what evidence would falsify your explanation. Discuss limited language coverage, tagged allergens, quotas and account-scoped state. Do not claim personal review you have not completed.

## Closed-book drills

1. Draw accounts → sessions, approvals and orders. Mark which values are hashed and which are snapshots.
2. Predict outcomes for ₹2,000, ₹2,000.01, a changed price, an expired ID and a concurrent guest edit. Find each enforcement point.
3. Given a chat allergy, explain what remains after clearing the cart. Demonstrate the safer profile alternative.
4. Explain why the two ₹500 and ₹400 scoring ceilings are both insufficient. Calculate the correct total for two ₹92 items.
5. Find the evidence of a native function response, a semantic fallback and an executed MCP call. Explain the difference without notes.

If you cannot locate a function or justify a claim, revisit the source before attesting. Use no external assistance during the actual interview.

# Practice walkthrough

Use this as a study guide. Explain each path in your own words. Run the demo before the single official attempt.

## Minutes 0–4 · What a user sees

Sign up with a fictional address, Bengaluru, vegetarian, peanut allergy and ₹300. Try “Order spicy Pani Puri under ₹300 in 30 minutes, no peanuts, I'm vegetarian”. Expand the tool trace. Check restaurant, allergens, ETA and total. Type “isko do kar do”. Each item cost ₹92 in the measured run. Ask why 2 × ₹92 fits but four portions do not. Decline once, type “review cart”, then say yes. Show live progress. Explain the 15-second simulation steps. No payment or restaurant request occurs.

## Minutes 4–8 · Which component decides?

Start at app/api/chat/route.ts, then src/agent.ts. The browser reads NDJSON while the agent calls the SDK over /mcp. A clear catalogue name can be resolved directly. “Make it two” with no cart asks which dish. One line permits a quantity edit. Multiple plausible lines require a choice. A replacement carries the previous quantity. An offered substitute waits for selection. A selection still needs checkout approval.

For a semantic example try “I crave a fiery chilli kick”. In src/semantic.ts, WordPiece IDs go through MiniLM. The normalized vector is compared with example vectors. The winning class must beat a minimum similarity and margin. The hot class selects min_spice 3. Code constructs the search. Contrast that with src/model.ts, where a local Llama request returned structured function arguments validated through Zod. Never describe semantic similarity as an LLM producing a function call. Explain why named tasks generally skip inference.

## Minutes 8–13 · Why confirmation lives in code

Follow app/mcp/route.ts into src/commerce.ts. Point to SELECT FOR UPDATE, quote, issue and DELETE RETURNING. A random ID authorizes one snapshot for one account for five minutes. Quantity, profile and group edits clear approvals and increment revision. Price and availability are checked again. If two requests race, one commits and empties the cart. The other has no orderable cart. A different account with an identical cart still cannot use the first ID. Above ₹2,000, the first ID can only yield a new challenge. The second call needs the new ID and explicit high-value flag.

Explain the boundary honestly. A third-party client must ask its user for confirmation. The server can prove possession of a valid capability. It cannot read human intent. The web agent additionally constrains yes to a pending preview.

## Minutes 13–17 · What actually failed

The first native-model test failed even though a cart could look right. The model sent empty strings in optional filters. Validation rejected its proposal. The fix removed blank optional values before validation. tests/agent.ts now asserts usage.toolCall alongside totals, edit, swap and placement. In tests/bonus.ts REQUIRE_MODEL=1 also requires real native tool proposals on two unfamiliar prompts.

A second failure was a measurement problem. The source profile said ₹400, and our original importer removed the budget before the scorer applied ₹500 to everyone. Neither ceiling allows a challenge above ₹2,000. scripts/official.ts now preserves the original field. npm run profiles applies the default only when the source omits a budget. Changing the test profile alone cannot create a missing menu item. Keep the baseline and run scripts/protocol.ts separately. It asks for consent to a different item and tests a feasible high-value profile. In another city nothing eligible fits the request. A safe stop is not a completed order.

### Demonstrate a genuine failure and fix

Open tests/cart-safety.mjs and src/policy.ts. In a fresh veg Bengaluru account without a saved allergy, “Order Pani Puri, I have a gluten allergy” used to add ₹92 of food. The profile guard worked but the language parser missed the restriction. The new policy extracts the allergy before any mutation. Try “Order Pani Puri” in a different fresh account and then “I cannot eat gluten”. The earlier approval can no longer authorize checkout. tests/late-allergy.mjs also checks this through the direct API.

“Do not order Pani Puri” exposed an English/Hinglish ambiguity. The original parser converted the first word to two portions before classifying the request. A first patch fixed negation but a new test found that “Do you have Pani Puri?” still added food. The revised parser identifies questions and negations first. Hindi counts apply only after that decision. Explain how to reproduce both failures and why testing the same 13 request texts in several cities missed them.

## Minutes 17–20 · Limits and ownership

Explain one trade-off you would change. A full-city scan works for 500 dishes per city on average. Larger deployments need indexed search. Shared-account tabs can race, so cart revisions reject stale edits. Speech recognition depends on the browser and its permission settings. Distinguish physical voice testing from simulated browser adapters. Show RUBRIC.md, explain the actual AI assistance, and only attest to code you can personally explain.