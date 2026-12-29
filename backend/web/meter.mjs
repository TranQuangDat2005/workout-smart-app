// Do not store prompts or replies. Reserve a byte-based input estimate and output ceiling
// before sending so concurrent requests cannot all spend the same remaining allowance.
export async function reserveUsage(c, db, member, owner, prompt, output) {
  const stamp = new Date().toISOString();
  const month = stamp.slice(0, 7);
  const minute = stamp.slice(0, 16);
  const {
    rows: [usage],
  } = await c.query('SELECT * FROM ws_meter WHERE owner=$1 AND month=$2 FOR UPDATE', [
    owner,
    month,
  ]);
  const recent = usage?.minute === minute ? usage.calls : 0;
  const tokens = Number(usage?.tokens ?? 0);
  if (!member.is_admin && member.rpm !== null && recent >= member.rpm)
    throw Object.assign(Error('Đã đạt giới hạn lượt AI trong phút này.'), { status: 429 });
  const reserve = Buffer.byteLength(prompt) + 128 + output;
  if (!member.is_admin && member.token_cap !== null && tokens + reserve > member.token_cap)
    throw Object.assign(
      Error('Hạn mức token tháng không đủ. Hãy rút gọn câu hỏi hoặc giảm dữ liệu gửi kèm.'),
      { status: 429 },
    );
  await c.query(
    `INSERT INTO ws_meter(owner,month,minute,calls,tokens) VALUES($1,$2,$3,$4,$5)
 ON CONFLICT(owner,month) DO UPDATE SET minute=$3,calls=$4,tokens=ws_meter.tokens+$5`,
    [owner, month, minute, recent + 1, reserve],
  );
  return async (actual) => {
    if (!Number.isSafeInteger(actual) || actual <= 0) return;
    await db.query('UPDATE ws_meter SET tokens=tokens+$3::bigint WHERE owner=$1 AND month=$2', [
      owner,
      month,
      actual - reserve,
    ]);
  };
}
