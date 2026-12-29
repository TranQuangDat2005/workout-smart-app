import { createHmac, timingSafeEqual } from 'node:crypto';
const fail = (status, message) => {
  throw Object.assign(Error(message), { status });
};
export function signature(data, key) {
  const raw = Object.keys(data)
    .sort()
    .map((k) => {
      const value = data[k];
      return (
        k +
        '=' +
        (value == null || value === 'null' || value === 'undefined'
          ? ''
          : typeof value === 'object'
            ? JSON.stringify(value)
            : value)
      );
    })
    .join('&');
  return createHmac('sha256', key).update(raw).digest('hex');
}
export function verified(payload, key) {
  const { data, signature: s } = payload ?? {};
  if (
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data) ||
    typeof s !== 'string' ||
    !/^[0-9a-f]{64}$/i.test(s) ||
    !timingSafeEqual(Buffer.from(signature(data, key), 'hex'), Buffer.from(s, 'hex'))
  )
    fail(400, 'Chữ ký payOS không hợp lệ.');
  return data;
}
export async function paymentLink(order, origin, credentials, send = fetch) {
  const { clientId, apiKey, checksum } = credentials;
  const url = origin + '/?billing=1';
  const data = {
    amount: order.amount,
    orderCode: Number(order.code),
    description: 'WS' + order.code,
    cancelUrl: url,
    returnUrl: url,
  };
  try {
    const result = await send('https://api-merchant.payos.vn/v2/payment-requests', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
      headers: { 'Content-Type': 'application/json', 'x-client-id': clientId, 'x-api-key': apiKey },
      body: JSON.stringify({
        ...data,
        expiredAt: Math.floor(+order.deadline / 1000),
        signature: signature(data, checksum),
      }),
    });
    if (!result.ok) throw Error();
    const response = await result.json();
    const link = verified(response, checksum);
    const checkout = new URL(link.checkoutUrl);
    if (
      response.code !== '00' ||
      link.orderCode !== data.orderCode ||
      link.amount !== data.amount ||
      link.currency !== 'VND' ||
      link.status !== 'PENDING' ||
      !link.paymentLinkId ||
      checkout.origin !== 'https://pay.payos.vn' ||
      checkout.username ||
      checkout.password
    )
      throw Error();
    return { id: link.paymentLinkId, url: checkout.href };
  } catch {
    fail(
      502,
      'Không xác minh được liên kết payOS. Hãy kiểm tra kênh thanh toán trước khi thử lại.',
    );
  }
}
