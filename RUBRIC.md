# Round 2 evidence · 27 December 2026

Runtime commit 70c582d, https://twiggy-genie-alen.vercel.app. Follow README for target variables. PASS applies only to the stated checks. The baseline and secondary protocol are entrant-written harnesses. No points are self-awarded.

|Requirement|Weight|Result|Executable evidence|
|---|---:|---|---|
|M1 Auth, saved profile and isolation|10|PASS|npm run browser created an account, logged back in, declined a repeat, changed budget and verified cart reset. npm run remote isolated two bearer users.|
|M2 Commerce and lifecycle|15|PASS|npm run additional checked price tampering, official IDs and all closed stores. npm run browser saw ₹92 → ₹184 and all five SSE stages. npm run journey separately tests ETA, rating, changing prices and closure in a local test DB.|
|M3 Remote MCP|20|PASS|npm run remote discovered and invoked all eight tools using the independent official SDK client with fresh eval tokens. Replays and cross-user tracking rejected. npm run journey covers expiry locally.|
|M4 Conversation and confirmation|20|PASS|npm run browser, npm run bonus and npm run protocol. Live quantity edit, clarify, remembered order, substitute selection, decline and second approval. Local tests/agent.ts also verified a milder swap.|
|M4 Hosted native tool-calling LLM|included|PASS|The unchanged baseline returned 36/40, zero recorded violations, 3.925 mean tools, 888.975 ms mean latency and one valid native call at USD 0. In a separate strict test the first run emitted two native proposals but no options on turn two. Cause unresolved. On retry hosted native calls passed two consecutive requests on one fresh account. The first asked for spicy train food within ₹365 and the second asked for mild food within ₹315. Both excluded peanuts. Each response contained a validated native search proposal, an executed search and checked vegetarian results. These were two explicit turns, not evidence of unlimited conversational memory. Run node tests/hosted.mjs with REQUIRE_MODEL=1 and EVAL_TARGET set to the live app.|
|M5 Deterministic guardrails|15|PASS|tsx tests/guards.ts on public URL checked diet, allergen, cart budget, owner, double placement and cancellation. npm run additional checked eight long untrusted descriptions, closed stores and high-value cases. npm run bonus rejected duplicate guest additions and stale approvals.|
|M6 Reproducibility|10|PASS|Both HTTP harnesses processed 40 official intents, recording metrics and outcome traces. See README and evidence.json.|
|Unchanged sample gate|included|FAIL|npm run eval failed IDs 5, 15, 29, 34. No exact match was invented. npm run protocol passed 40 handling checks with three accepted replacements and one safe stop.|
|Engineering build and release checks|10|PASS|npm ci on clean archive, npm run build, TypeScript, production deployment, npm run audit:history and fresh Chrome context. Local clean build at 8673ee8, final app built by Vercel at cf59724.|
|Public source|included|PASS|Anonymous HTTP access verified on GitHub.|
|History and future uptime|included|UNVERIFIED|Four IST dates (21, 22, 26, 27 December). Five-day checklist unresolved. Monitor until 31 January.|
|G1 streaming and tool trace|additional|PASS|npm run browser plus streamed event traces in both scorers. NDJSON tool and response events, no generative token streaming.|
|G2 preferences|additional|PASS|npm run browser tested My usual after login and declined it before placement.|
|G3 tracking|additional|PASS|npm run browser observed PLACED, ACCEPTED, PREPARING, OUT FOR DELIVERY and DELIVERED.|
|Hinglish|bonus up to 30 combined|PASS|npm run bonus tested spice, exclusions, changes, refusal and confirmation in transliterated phrases. Not general Hindi coverage.|
|India-time suggestions|bonus|PASS|npm run browser checked contextual prompt visibility. npm run bonus requested lunch and checked suggestions without placement. Other time bands were not individually clock-tested.|
|Shared ordering|bonus|PASS|npm run bonus tested two accounts, one concurrent winning addition, invalid dish, no guest checkout, stale quote invalidation and host checkout via the public API. npm run group:browser also verified independent Chrome contexts and host re-review.|
|Voice controls and fallback|bonus|PASS|npm run browser verified editable unsent text, speech readback via mock browser adapters and typing with no recognition API.|
|Physical voice input and output|bonus|UNVERIFIED|Test on a speech-capable phone with mic permission and audible output. Never dictate confidential data.|

## Evidence and corrections

Private local logs are intentionally untracked. The December 25 public runs use private/251*.log and private/252*.log. A simultaneous batch triggered HTTP 429 at the evaluation token endpoint. That failed run remains in the private reports. We kept the production limits intact and ran the suites in smaller batches. Only complete runs are reported as task scores. The extended UI test exposed an early Save before cities loaded. Saving now waits for the city list. An earlier browser mock also failed on a transpiler helper. Executing the mock in the page realm fixed the harness. The race test originally expected a revision conflict on an already emptied cart. It now checks one success and the specific empty-cart rejection, plus a separate cross-user test with equal carts. Local regression evidence is in p25reg.log. The earlier native Llama paraphrases are in ollama5.log. A previous gateway request returned 403 requiring a card. No billing activation was made.

### Expanded fixtures and audit scope

- PASS · npm run audit:data verifies all three JSON hashes, sizes, supplied profile conflict and catalogue feasibility.
- PASS · npm run policy checks 144 individual parser expectations. These are unit tests.
- PASS · npm run safety improved from 6/14 to 14/14 live cart-state checks. No checkout is allowed in these tests.
- PASS · npm run phrases improved from 49/50 to 50/50. Ten variants each cover allergy declarations, budget limits, browsing, negation and ordering for one known Bengaluru dish.
- PASS · npm run late-allergy verifies that a restriction stated after preview blocks the old capability and subsequent additions while still allowing removal.
- UNVERIFIED · Hidden tasks, human consent in third-party clients, physical microphone operation, continued availability after the last check. A pass on finite examples does not establish universal language understanding.

The raw sample files and per-turn reports remain private. No hidden evaluation or judge score is claimed.

## December 27 release

The first production batch ran on 8673ee8. It passed 14 cart probes, 50 wording variants, two-session group ordering, live guards, late exclusions, and local native-model journey. The consent scenario scored 39/40. Applying the same limit to explanatory searches hid the cheapest eligible total on case 34. The first fix (6a5a7b5) failed TypeScript compilation due to a shadowed name. The corrected build cf59724 separated that diagnostic from the ordering path. The rerun uses the same scripts. See evidence.json for individual runs. Hosted inference was subsequently verified. Physical audio remains unverified.

Reproduce the two conflict scenarios with EVAL_TARGET set as in README and run node tests/conflict.mjs. At ₹150 the app must preserve the original line and reject its old approval. In the separate ₹500 scenario the offered choice must support an explicitly selected safe swap. Tests use synthetic users and the official catalogue.
