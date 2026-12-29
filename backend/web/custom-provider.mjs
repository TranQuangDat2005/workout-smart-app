import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { BlockList, isIP } from "node:net";

const blocked = new BlockList();
for (const subnet of [
  "0.0.0.0/8",
  "10.0.0.0/8",
  "100.64.0.0/10",
  "127.0.0.0/8",
  "169.254.0.0/16",
  "172.16.0.0/12",
  "192.0.0.0/24",
  "192.0.2.0/24",
  "192.88.99.0/24",
  "192.168.0.0/16",
  "198.18.0.0/15",
  "198.51.100.0/24",
  "203.0.113.0/24",
  "224.0.0.0/3",
  "168.63.129.16/32",
]) {
  const [network, bits] = subnet.split("/");
  blocked.addSubnet(network, Number(bits));
}
export function publicAddress(ip) {
  return isIP(ip) === 4 && !blocked.check(ip);
}
export function customProvider(config,managed=false) {
  const invalid = () => {
    throw Object.assign(
      Error(
        "Cần địa chỉ Chat Completions HTTPS công khai và mã mô hình hợp lệ.",
      ),
      { status: 400 },
    );
  };
  if (
    typeof config?.url !== "string" ||
    config.url.length > 540 ||
    typeof config.model !== "string" ||
    !/^[a-zA-Z0-9_.:/@+-]{1,150}$/.test(config.model)
  )
    invalid();
  let url;
  try {
    url = new URL(config.url);
  } catch {
    invalid();
  }
  if (
    url.protocol !== "https:" ||
    url.port ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname) ||
    (!/^[/a-zA-Z0-9._~-]+$/.test(url.pathname) || (!managed && !url.pathname.endsWith('/chat/completions')))
  )
    invalid();
  return {
    id: "custom",
    name: url.hostname,
    url: url.href,
    model: config.model,
  };
}

// Resolve once, pin the verified address and keep the original TLS hostname.
// No server key, cookies, redirects, local addresses or caller-provided headers.
export async function postCustom(endpoint, { headers, body, signal }) {
  const url = new URL(endpoint);
  const addresses = await lookup(url.hostname, { family: 4, all: true });
  if (
    !addresses.length ||
    addresses.some(({ address }) => !publicAddress(address))
  )
    throw Object.assign(Error("Dịch vụ AI phải có địa chỉ IPv4 công khai."), {
      status: 400,
    });
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        method: "POST",
        agent: false,
        family: 4,
        signal,
        lookup: (_name, _opts, cb) => cb(null, addresses[0].address, 4),
        headers: {
          "Content-Type": "application/json",
          Authorization: headers.Authorization,
        },
      },
      (res) => {
        const status = res.statusCode;
        if (status !== 200) {
          res.destroy();
          resolve({ status, ok: false });
          return;
        }
        const chunks = [];
        let bytes = 0;
        res.on("error", reject);
        res.on("data", (chunk) => {
          bytes += chunk.length;
          if (bytes > 1024 * 1024) {
            res.destroy(Error("Phản hồi quá lớn"));
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () =>
          resolve({
            status,
            ok: true,
            json: async () =>
              JSON.parse(Buffer.concat(chunks).toString("utf8")),
          }),
        );
      },
    );
    req.on("error", reject);
    req.end(body);
  });
}
