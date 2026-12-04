import test from "node:test";
import assert from "node:assert/strict";

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
const { callAI, extractJsonPayload, setProvider, setSetting } = await import("./ai.js");

test("reads the reply JSON however the model wraps it", () => {
  assert.deepEqual(extractJsonPayload('{"a":1}'), { a: 1 });
  assert.deepEqual(extractJsonPayload('Sure!\n```json\n{"a": 1,}\n```'), { a: 1 });
  assert.deepEqual(extractJsonPayload('<think>hmm</think> Here: {"a": "x"} done'), { a: "x" });
});

test("calls the picked provider with the player's key and model", async () => {
  const sent = [];
  globalThis.fetch = async (url, init) => {
    sent.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    const reply = url.includes("anthropic") ? { content: [{ type: "text", text: "hi" }] }
      : url.includes("googleapis") ? { candidates: [{ content: { parts: [{ text: "hi" }] } }] }
      : { choices: [{ message: { content: "hi" } }] };
    return new Response(JSON.stringify(reply), { status: 200 });
  };
  const history = [{ role: "user", parts: [{ text: "hello" }] }];
  await assert.rejects(callAI("sys", history), /API key/); // gemini by default, no key yet
  setSetting("gemini", "apiKey", "g-key");
  assert.equal(await callAI("sys", history), "hi");
  assert.match(sent[0].url, /models\/gemini-3\.5-flash-lite:generateContent\?key=g-key$/);
  setProvider("anthropic"); setSetting("anthropic", "apiKey", "a-key");
  assert.equal(await callAI("sys", history, { maxTokens: 100 }), "hi");
  assert.equal(sent[1].headers["x-api-key"], "a-key");
  assert.equal(sent[1].body.system, "sys");
  assert.equal(sent[1].body.max_tokens, 100);
  setProvider("openai-compatible"); setSetting("openai-compatible", "endpoint", "https://x.test/v1/"); setSetting("openai-compatible", "model", "m");
  assert.equal(await callAI("sys", history), "hi");
  assert.equal(sent[2].url, "https://x.test/v1/chat/completions");
  assert.equal(sent[2].body.messages[0].content, "sys");
  assert.equal(store.get("openai_compatible_endpoint"), "https://x.test/v1/"); // same keys as Open Historia's settings
});
