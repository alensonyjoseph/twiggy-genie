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