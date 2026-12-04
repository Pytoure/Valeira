// Must match `basePath` in next.config.ts.
// We keep this as a constant (rather than reading process.env.NEXT_PUBLIC_BASE_PATH
// at runtime) because NEXT_PUBLIC_* env vars don't reliably make it into the browser
// bundle when building via the Vercel CLI (vs. Vercel's native Git integration).
export const BASE_PATH = '/eye-data';
