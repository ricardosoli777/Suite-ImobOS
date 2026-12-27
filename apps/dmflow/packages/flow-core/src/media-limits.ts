export const MEDIA_LIMIT_BYTES = { image: 8_000_000, audio: 25_000_000, video: 25_000_000 } as const;
export const MAX_MEDIA_BYTES = 25_000_000;
export function mediaLimit(kind: keyof typeof MEDIA_LIMIT_BYTES) { return MEDIA_LIMIT_BYTES[kind]; }
