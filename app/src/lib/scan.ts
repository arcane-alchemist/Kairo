export function attendanceId(token: string, kind: 'qr' | 'nfc') {
  const match = token.match(/^(qr|nfc)\.([1-9]\d*)\.[a-f0-9-]{36}\.\d+\.[a-f0-9]{16,64}\.[a-f0-9]{64}$/);
  const legacy = kind === 'qr' && token.match(/^([1-9]\d*)\.\d+\.[a-f0-9]{64}$/);
  const id = Number(match?.[1] === kind ? match[2] : legacy && legacy[1]);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function parseScan(raw: string, site: string) {
  const text = raw.trim();
  if (text.length > 4096) return null;
  const eventId = attendanceId(text, 'qr');
  if (eventId) return { kind: 'qr', eventId, qrToken: text } as const;

  try {
    const url = new URL(text);
    if (url.username || url.password) return null;
    if (url.protocol !== 'kairo:' && url.origin !== new URL(site).origin) return null;
    const route = url.protocol === 'kairo:' ? url.host + url.pathname :
      url.hash.slice(1) || url.pathname;
    const [part, query] = route.split('?');
    const path = part.replace(/^\/+|\/+$/g, '');
    const params = new URLSearchParams(query);
    const redeem = path.match(/^redeem\/([a-f0-9]{32})$/);
    if (redeem) return { kind: 'redeem', token: redeem[1] } as const;
    const drop = url.searchParams.get('drop');
    const rawId = path ? path.match(/^(?:drop|event)\/([1-9]\d*)$/)?.[1] : drop;
    if (!rawId || !/^[1-9]\d*$/.test(rawId) || (drop !== null && drop !== rawId)) return null;
    const id = Number(rawId);
    if (!Number.isSafeInteger(id)) return null;
    // The website can place the challenge before the hash or inside it.
    const tokens = [...url.searchParams.getAll('qr'), ...params.getAll('qr')];
    if (!tokens.length) return { kind: 'event', eventId: id } as const;
    if (tokens.length === 1 && attendanceId(tokens[0], 'qr') === id)
      return { kind: 'qr', eventId: id, qrToken: tokens[0] } as const;
  } catch {
    return null;
  }
  return null;
}

// Generic QR content is never used as proof of attendance. Only offer known
// external handlers, with an explicit preview before leaving Kairo.
export function scanDestination(raw: string, site: string) {
  const text = raw.trim();
  const kairo = parseScan(text, site);
  if (kairo) return kairo;
  const value = /^www\./i.test(text) ? 'https://' + text : text;
  try {
    const url = new URL(value);
    if (!url.username && !url.password && !/[\u0000-\u001f]/.test(value)) {
      if (['http:', 'https:'].includes(url.protocol)) {
        if (url.origin === new URL(site).origin && /[?&]qr=/.test(value)) return { kind: 'invalid' } as const;
        return { kind: 'link', url: url.href, title: url.host } as const;
      }
      if (['tel:', 'mailto:', 'sms:', 'geo:'].includes(url.protocol))
        return { kind: 'link', url: url.href, title: 'Open in another app' } as const;
    }
  } catch {
    // Ordinary QR text can still be viewed and copied.
  }
  return { kind: 'text', text } as const;
}
