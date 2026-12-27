# Twiggy Genie architecture

All transactions simulate food delivery. No payment or delivery integrations exist.

```mermaid
flowchart TD
  B[Browser] -->|cookie and request| A[Genie NDJSON chat]
  A -->|free text| M[Ollama or optional free tool model]
  A -->|semantic fallback| E[MiniLM and ONNX Runtime]
  A -->|SDK client| T[Streamable HTTP /mcp]
  X[External client] -->|Bearer| T
  T --> C[Commerce transaction]
  B --> R[HTTP commerce and group routes]
  R --> C
  C --> D[(PostgreSQL)]
  B -->|EventSource| S[Tracking route]
  S --> C
```

## The trust boundary

A session is a random 32-byte token. PostgreSQL stores its digest, owner and seven-day expiry. Browser sessions use HTTP-only SameSite Strict cookies with Secure on HTTPS. Password hashes use scrypt and per-user salts. MCP always needs a bearer token. The acting user comes from the session regardless of submitted fields. Same-origin checks apply to browser requests. A server client may omit Origin. The evaluation endpoint creates a fresh isolated user each time.

The browser reads streamed NDJSON events. The agent reads cart state over the actual remote MCP transport. src/policy.ts extracts exclusions, ceilings and read-only or negative intent before edits. It keeps English auxiliary verbs intact and only resolves Hinglish counts after detecting questions. A newly declared diet or recognized allergy tightens the active cart policy and revokes outstanding approvals. An incompatible line can still be viewed and removed. The backend rechecks the restriction on additions, group changes, previews and checkout. Profile exclusions persist across orders. Conversation-level restrictions expire when the cart is cleared. It resolves named dishes and explicit edits, remembers scoped alternative IDs, and asks a single question when the target is unclear. Free-form input can request a search proposal from a native function-calling model. The embedded encoder uses WordPiece, quantized MiniLM, normalized mean pooling and cosine similarity to example requests. It ranks speed or price or proposes a spice filter. Low confidence falls back to literal constraints or clarification. Semantic routing and native function calls have separate telemetry. The application streams tool events and composed reply fragments. It does not stream generative tokens. Explicit user turns handle consent. Only the eight named MCP tools are exposed.

## Data and concurrency

- accounts stores normalized profile, cart lines, revision and conversation context. sessions references its owner. use_buckets stores hashed scope, fixed time window and request count.
- restaurants and dishes retain official IDs. scripts/official.ts drops untrusted restaurant descriptions before inserting rows. The catalogue loader uses the supplied is_open snapshot. It retains open_hours as metadata. ETA uses prep plus three minutes per kilometre rounded up, with great-circle distance to supplied coordinates or the mean restaurant location in the city. The supplied data has no live traffic. Integer paise are used for sums. No additional fees.
- Each commerce transaction locks its account, checks revision and loads current catalogue data. A quote enforces one restaurant, diet, declared allergens, availability, maximum ETA and budget. User instructions can tighten profile limits. Emptying the cart clears temporary constraints. Updating preferences clears the cart.
- approvals holds digest, owner, revision, full quote, expiry and whether this is a second challenge. Preview replaces any outstanding approval. Placement deletes a matching unexpired row inside the transaction and compares a freshly computed quote. A mismatch rolls the transaction back. Above ₹2,000 the first approval only creates a fresh challenge. A second explicit approval is required. Each order has an immutable snapshot and unique owner/revision pair. Concurrent retries serialize. A direct MCP client must obtain the user's consent before passing the capability. A bearer token cannot prove a human clicked Yes.
- orders derives the five stages from PostgreSQL elapsed time in 15-second intervals. Cancelling after delivery fails. SSE reconnects between bounded streams and closes at delivery or cancellation. No worker has to stay awake.
- A group link carries a random secret in the URL fragment. Only a digest and 15-minute expiry live in host context. Authenticated friends in the same city get compatible items for the host restaurant, never the address. A successful addition clears the link and outstanding approvals. Each guest gets one addition per invite. The host must review again.

## Operational trade-offs

One Next.js deployment keeps the shared transaction path small. HTTP calls between Genie and MCP add latency but exercise the same contract as external assistants. A city scan is practical for this catalogue. At larger scale use indexed search and an indexed invite table. Context is per account, so parallel tabs should refresh after edits. Natural-language allergy extraction has limited vocabulary. Put exclusions in the profile. This is not a medical or real ordering service. Tests can only verify the supplied labels. Memory supports the last non-cancelled order and asks about multi-item repeats.

The hosted build uses a dedicated database role and TLS trust configured server-side. Keep raw data, connection material, service credentials, generated weights and runtime reports out of Git. Production uses the canonical APP_ORIGIN for MCP loopback. A preview using a different database must get a matching origin.
## December 27 · Conflict recovery

The account context holds restrictions, not a full conversation transcript. rememberSafety locks the account before persisting tighter limits and deleting outstanding capabilities. view_cart computes checks from the stored limits, profile and current lines. This lets a customer inspect and remove a newly incompatible item. preview_order and place_order still require a valid quote. For a single-line conflict, Genie filters currently available replacements by quantity, total and exclusions. It stores a replacement ID alongside the options. A selection triggers a swap using the current revision, then a new preview. The minimum-price explanation is a scalar catalogue query. It cannot grant an exception. Multi-line conflicts require a specific edit. Broader limits require clearing the cart or editing the profile.
