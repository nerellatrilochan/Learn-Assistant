---
name: OpenAI web search for real links
description: How to get real, working external URLs from the OpenAI integration instead of hallucinated ones.
---

# Real external links via OpenAI web search

To produce real (non-hallucinated) external URLs, use the OpenAI **Responses API**
with the `web_search` tool, not chat completions:

```ts
const response = await openai.responses.create({
  model: MODEL,                      // gpt-5.4 works
  tools: [{ type: "web_search" }],
  input: prompt,                     // ask for a JSON array of {title,description,url}
});
const text = response.output_text ?? "";
```

**Why:** Plain chat completions invent URLs that 404. The `web_search` tool grounds
the model in live results so the links resolve. Verified working in the study-assistant
resource-curation flow (returned NCERT, Khan Academy, Vedantu, CBSE links).

**How to apply:** When a feature needs the model to cite/return real web resources,
reach for `openai.responses.create` + `web_search`. Parse `output_text` defensively
(strip ```json fences, fall back to first `[...]`/`{...}` substring) since the tool
output is plain text, and throw on an empty list so callers can surface a 502.
