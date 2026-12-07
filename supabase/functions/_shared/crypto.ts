function hexEncode(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function hmacSha256Hex(secret: string, payload: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  return hexEncode(new Uint8Array(sig));
}

export async function verifyRazorpaySignature(
  secret: string,
  payload: string,
  receivedSignature: string
): Promise<boolean> {
  if (!secret || !payload || !receivedSignature) return false;
  const expected = await hmacSha256Hex(secret, payload);
  return constantTimeEqual(expected.toLowerCase(), receivedSignature.trim().toLowerCase());
}
