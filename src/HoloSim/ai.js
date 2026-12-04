// HoloSim's own AI client: one call to the provider the player picked, straight from the browser, so their
// API key only ever goes to that provider. Settings use the same localStorage keys as Open Historia's client.
import { repairLooseJson, salvageCutJson } from "./jsonRepair.js";

export const PROVIDERS = {
  gemini: { label: "Gemini", hint: "Free key at aistudio.google.com/app/apikey", model: "gemini-3.5-flash-lite" },
  openai: { label: "OpenAI", hint: "Key from platform.openai.com", model: "gpt-5-mini" },
  anthropic: { label: "Anthropic (Claude)", hint: "Key from console.anthropic.com", model: "claude-haiku-4-5" },
  "openai-compatible": { label: "OpenAI Compatible", hint: "OpenRouter, Ollama, LM Studio…", model: "", endpoint: true },
  "anthropic-compatible": { label: "Anthropic Compatible", hint: "A proxy speaking the Messages API", model: "claude-haiku-4-5", endpoint: true },
};

const keyOf = (provider, field) => `${provider.replace("-", "_")}_${field === "apiKey" ? "api_key" : field}`;
export const getProvider = () => (PROVIDERS[localStorage.getItem("api_provider")] ? localStorage.getItem("api_provider") : "gemini");
export const setProvider = (p) => localStorage.setItem("api_provider", p);
export const getSetting = (provider, field) => localStorage.getItem(keyOf(provider, field)) || "";
export const setSetting = (provider, field, value) => localStorage.setItem(keyOf(provider, field), value);

const errorText = async (res, fallback) => {
  const text = await res.text().catch(() => "");
  try { const j = JSON.parse(text); return j.error?.message || j.message || fallback; } catch { return text.trim() || fallback; }
};

// history: [{ role: "user" | "model", parts: [{ text }] }]. Returns the reply text.
export async function callAI(system, history, { maxTokens = 3000, signal } = {}) {
  const provider = getProvider();
  const p = PROVIDERS[provider];
  const key = getSetting(provider, "apiKey").trim();
  const model = getSetting(provider, "model").trim() || p.model;
  const endpoint = getSetting(provider, "endpoint").trim().replace(/\/$/, "");
  if (!key && !p.endpoint) throw new Error(`Open AI Settings and paste your ${p.label} API key (${p.hint}).`);
  if (p.endpoint && !endpoint) throw new Error(`Open AI Settings and enter your ${p.label} endpoint.`);
  if (!model) throw new Error(`Open AI Settings and enter a ${p.label} model name.`);
  const msgs = history.map((h) => ({ role: h.role === "model" ? "assistant" : "user", content: h.parts[0].text }));
  const post = (url, headers, body) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal });

  let res, read;
  if (provider === "gemini") {
    res = await post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`, {},
      { system_instruction: { parts: [{ text: system }] }, contents: history });
    read = (d) => (d.candidates?.[0]?.content?.parts || []).map((x) => x.text || "").join("");
  } else if (provider === "anthropic" || provider === "anthropic-compatible") {
    const native = provider === "anthropic";
    res = await post(`${native ? "https://api.anthropic.com/v1" : endpoint}/messages`,
      { "anthropic-version": "2023-06-01", ...(key ? { "x-api-key": key } : {}), ...(native ? { "anthropic-dangerous-direct-browser-access": "true" } : {}) },
      { model, system, max_tokens: maxTokens, messages: msgs });
    read = (d) => (d.content || []).filter((b) => b.type === "text").map((b) => b.text).join("\n\n");
  } else {
    const native = provider === "openai";
    res = await post(`${native ? "https://api.openai.com/v1" : endpoint}/chat/completions`, key ? { Authorization: `Bearer ${key}` } : {},
      { model, messages: [{ role: "system", content: system }, ...msgs], [native ? "max_completion_tokens" : "max_tokens"]: maxTokens });
    read = (d) => d.choices?.[0]?.message?.content || "";
  }
  if (!res.ok) throw new Error(`${p.label}: ${await errorText(res, `request failed (${res.status})`)}`);
  const text = read(await res.json()).replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  if (!text) throw new Error(`${p.label} sent an empty reply. Try again.`);
  return text;
}

const tryParse = (s) => { try { return JSON.parse(s); } catch { return null; } };
const lenient = (s) => tryParse(s) || tryParse(repairLooseJson(s.replace(/[“”]/g, '"').replace(/,\s*([}\]])/g, "$1")));

// The reply's JSON object: as-is, inside a ``` fence, between its outermost braces, or salvaged from a cut-off reply.
export function extractJsonPayload(text) {
  const fence = /```[a-z]*\s*([\s\S]*?)```/i.exec(text)?.[1];
  const braces = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  for (const s of [text, fence, braces]) {
    const parsed = s && lenient(s.trim());
    if (parsed && typeof parsed === "object") return parsed;
  }
  return salvageCutJson(text, lenient);
}
