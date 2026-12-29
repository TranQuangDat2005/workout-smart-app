import dns from "node:dns/promises";
import https from "node:https";
import { syncBuiltinESMExports } from "node:module";
import { PassThrough } from "node:stream";
import { EventEmitter } from "node:events";
import { createPersonalAssistant } from "./assistant.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { createWebAssistant } from "./assistant.mjs";
import { customProvider, publicAddress } from "./custom-provider.mjs";

const url = "https://models.example.com/api/v1/chat/completions";
const model = "vendor/model:trial";

test("custom providers require a Chat Completions URL without credentials or query", () => {
  assert.deepEqual(customProvider({ url, model }), {
    id: "custom",
    name: "models.example.com",
    url,
    model,
  });
  for (const invalid of [
    undefined,
    {},
    { url, model: "x y" },
    ...[
      "http://models.example.com/v1/chat/completions",
      "https://localhost/v1/chat/completions",
      "https://127.0.0.1/v1/chat/completions",
      "https://foo:bar@models.example.com/v1/chat/completions",
      "https://models.example.com:9000/chat/completions",
      url + "?api_key=secret",
      url + "#key",
      url + "/other",
    ].map((url) => ({ url, model })),
  ]) {
    assert.throws(() => customProvider(invalid), { status: 400 });
  }
});

test("the custom web transport rejects private, loopback and special addresses", () => {
  for (const ip of [
    "::1",
    "::ffff:127.0.0.1",
    "0.0.0.0",
    "10.0.0.1",
    "100.64.0.1",
    "127.1.2.3",
    "169.254.169.254",
    "172.31.0.1",
    "192.168.0.1",
    "198.18.1.1",
    "224.0.0.1",
    "255.255.255.255",
  ]) {
    assert.equal(publicAddress(ip), false, ip);
  }
  assert.equal(publicAddress("8.8.8.8"), true);
});

test("custom connections never inherit server credentials", async () => {
  const assistant = createWebAssistant(null, {
    keys: { openai: "server-only", custom: "never-use" },
  });
  await assert.rejects(
    assistant.ask("tester", "hello", "custom", undefined, { url, model }),
    { status: 503 },
  );
  await assert.rejects(
    assistant.ask("tester", "hello", "custom", "short", { url, model }),
    { status: 400 },
  );
});

test("each built-in provider gets a larger response budget for a full plan only", async () => {
  const db = {
    connect: async () => ({
      query: async () => ({ rows: [{ total: 0, used: 0 }] }),
      release() {},
    }),
  };
  const requests = [];
  const assistant = createWebAssistant(db, {
    transport: async (_url, options) => {
      requests.push(JSON.parse(options.body));
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: "ok" }] } }],
          choices: [{ message: { content: "ok" } }],
        }),
      };
    },
  });
  for (const provider of ["openai", "gemini", "groq", "openrouter"]) {
    for (const [question, limit] of [
      ["hello", 512],
      ["WS1\n{}", 4096],
      ["again", 512],
    ]) {
      assert.deepEqual(
        await assistant.ask("tester", question, provider, "synthetic"),
        { text: "ok" },
      );
      const body = requests.pop();
      assert.equal(
        body.max_completion_tokens ??
          body.max_tokens ??
          body.generationConfig?.maxOutputTokens,
        limit,
      );
    }
  }
});

test("the compatible endpoint receives one pinned request and only its own key", async (t) => {
  let addresses = [{ address: "8.8.8.8", family: 4 }];
  let status = 200;
  const calls = [];
  t.mock.method(dns, "lookup", async () => addresses);
  t.mock.method(https, "request", (endpoint, options, respond) => {
    const req = new EventEmitter();
    req.end = (body) => {
      options.lookup(endpoint.hostname, {}, (error, ip) => {
        calls.push({
          url: endpoint.href,
          ip,
          headers: options.headers,
          body: JSON.parse(body),
        });
      });
      const response = new PassThrough();
      response.statusCode = status;
      respond(response);
      response.end(
        JSON.stringify({ choices: [{ message: { content: "received" } }] }),
      );
    };
    return req;
  });
  syncBuiltinESMExports();
  try {
    const client = createPersonalAssistant();
    const send = () =>
      client.ask("tester", "WS1\n{}", "custom", "synthetic-test", {
        url,
        model,
      });
    assert.deepEqual(await send(), { text: "received" });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].ip, "8.8.8.8");
    assert.equal(calls[0].url, url);
    assert.deepEqual(calls[0].headers, {
      "Content-Type": "application/json",
      Authorization: "Bearer synthetic-test",
    });
    assert.equal(calls[0].body.model, model);
    assert.equal(calls[0].body.messages[1].content, "WS1\n{}");
    status = 302;
    await assert.rejects(send(), { status: 502 });
    addresses.push({ address: "127.0.0.1", family: 4 });
    await assert.rejects(send(), { status: 400 });
    assert.equal(calls.length, 2);
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
});
