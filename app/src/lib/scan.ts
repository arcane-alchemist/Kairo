export function attendanceId(token: string, kind: 'qr' | 'nfc') {
  const match = token.match(/^(qr|nfc)\.([1-9]\d*)\.[a-f0-9-]{36}\.\d+\.[a-f0-9]{16,64}\.[a-f0-9]{64}$/);
  const legacy = kind === 'qr' && token.match(/^([1-9]\d*)\.\d+\.[a-f0-9]{64}$/);
  const id = Number(match?.[1] === kind ? match[2] : legacy && legacy[1]);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function parseScan(raw: string, site: string) {
  const text = raw.trim();
  if (text.length > 1024) return null;
  const eventId = attendanceId(text, 'qr');
  if (eventId) return { kind: 'qr', eventId, qrToken: text } as const;

  try {
    const url = new URL(text);
    if (url.protocol !== 'kairo:' && url.origin !== new URL(site).origin) return null;
    const route = url.protocol === 'kairo:' ? url.host + url.pathname + url.search :
      url.hash.slice(1) || url.pathname.slice(1) + url.search;
    const [path, query] = route.split('?');
    const params = new URLSearchParams(query);
    const redeem = path.match(/^redeem\/([a-f0-9]{32})$/);
    if (redeem) return { kind: 'redeem', token: redeem[1] } as const;
    const id = Number(path.match(/^drop\/([1-9]\d*)$/)?.[1] || (!path && params.get('drop')));
    if (!Number.isSafeInteger(id) || id <= 0) return null;
    const qrToken = params.get('qr');
    if (qrToken === null) return { kind: 'event', eventId: id } as const;
    if (attendanceId(qrToken, 'qr') === id) return { kind: 'qr', eventId: id, qrToken } as const;
  } catch {
    return null;
  }
  return null;
}
