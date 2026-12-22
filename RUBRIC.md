# Round 2 evidence · 22 December 2026

Runtime commit f246bb4, https://twiggy-genie-alen.vercel.app. Follow README for target variables. PASS applies only to the stated checks. The baseline and secondary protocol are entrant-written harnesses. No points are self-awarded.

|Requirement|Weight|Result|Executable evidence|
|---|---:|---|---|
|M1 Auth, saved profile and isolation|10|PASS|npm run browser created an account, logged back in, declined a repeat, changed budget and verified cart reset. npm run remote isolated two bearer users.|
|M2 Commerce and lifecycle|15|PASS|npm run additional checked price tampering, official IDs and all closed stores. npm run browser saw ₹92 → ₹184 and all five SSE stages. npm run journey separately tests ETA, rating, changing prices and closure in a local test DB.|
|M3 Remote MCP|20|PASS|npm run remote discovered and invoked all eight tools using the independent official SDK client with fresh eval tokens. Replays and cross-user tracking rejected. npm run journey covers expiry locally.|
|M4 Conversation and confirmation|20|PASS|npm run browser, npm run bonus and npm run protocol. Live quantity edit, clarify, remembered order, substitute selection, decline and second approval. Local tests/agent.ts also verified a milder swap.|
|M4 Hosted native tool-calling LLM|included|UNVERIFIED|Hosted MiniLM performed semantic routing. Native model tool calls passed two local paraphrases with REQUIRE_MODEL=1. No public native tool response observed. Recheck with REQUIRE_MODEL=1 against the deployment after key setup.|
|M5 Deterministic guardrails|15|PASS|tsx tests/guards.ts on public URL checked diet, allergen, cart budget, owner, double placement and cancellation. npm run additional checked eight long untrusted descriptions, closed stores and high-value cases. npm run bonus rejected duplicate guest additions and stale approvals.|
|M6 Reproducibility|10|PASS|Both HTTP harnesses processed 40 official intents, recording metrics and outcome traces. See README and evidence.json.|
|Unchanged sample gate|included|FAIL|npm run eval failed IDs 5, 15, 29, 34. No exact match was invented. npm run protocol passed 40 handling checks with three accepted replacements and one safe stop.|
|Engineering build and release checks|10|PASS|npm ci on clean archive, npm run build, TypeScript, production deployment, npm run audit:history and fresh Chrome context. Local clean build at 49c6a04, final app built by Vercel at f246bb4.|
|Public GitHub and sustained uptime|included|UNVERIFIED|No public repository authorized. Commit history currently spans 21 and 22 Dec. Five distinct days are not established. Future uptime through 31 Jan requires monitoring.|
|G1 streaming and tool trace|additional|PASS|npm run browser plus streamed event traces in both scorers. NDJSON tool and response events, no generative token streaming.|
|G2 preferences|additional|PASS|npm run browser tested My usual after login and declined it before placement.|
|G3 tracking|additional|PASS|npm run browser observed PLACED, ACCEPTED, PREPARING, OUT FOR DELIVERY and DELIVERED.|
|Hinglish|bonus up to 30 combined|PASS|npm run bonus tested spice, exclusions, changes, refusal and confirmation in transliterated phrases. Not general Hindi coverage.|
|India-time suggestions|bonus|PASS|npm run browser checked contextual prompt visibility. npm run bonus requested lunch and checked suggestions without placement. Other time bands were not individually clock-tested.|
|Shared ordering|bonus|PASS|npm run bonus tested two accounts, one concurrent winning addition, invalid dish, no guest checkout, stale quote invalidation and host checkout via the public API.|
|Voice controls and fallback|bonus|PASS|npm run browser verified editable unsent text, speech readback via mock browser adapters and typing with no recognition API.|
|Physical voice input and output|bonus|UNVERIFIED|Test on a speech-capable phone with mic permission and audible output. Never dictate confidential data.|

## Evidence and corrections

Private local logs are intentionally untracked. The final public run used base6.log, proto6.log, mcp6.log, supp6.log, sem6.log, gates6.log and ui7.log. The extended UI test exposed an early Save before cities loaded. Saving now waits for the city list. An earlier browser mock also failed on a transpiler helper. Executing the mock in the page realm fixed the harness. The race test originally expected a revision conflict on an already emptied cart. It now checks one success and the specific empty-cart rejection, plus a separate cross-user test with equal carts. Local regression and Llama evidence are in reg5.log and ollama5.log. A previous gateway request returned 403 requiring a card. No billing activation was made.

Check both links and any organizer clarifications before submitting. The dashboard says 27 Dec but the supplied rules text says 26 Dec, both 23:59 IST. Use the earlier cutoff unless clarified.