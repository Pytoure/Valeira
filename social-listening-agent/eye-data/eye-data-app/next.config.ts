import type { NextConfig } from 'next';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { BASE_PATH } from './src/lib/base-path';

const root = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  basePath: BASE_PATH || undefined,
  turbopack: {
    // Prevent Next from inferring the workspace root from unrelated lockfiles.
    root,
  },
};

export default nextConfig;
