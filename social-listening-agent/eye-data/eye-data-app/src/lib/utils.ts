import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

import { BASE_PATH } from './base-path';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Prepends the Next.js basePath (defined in next.config.ts) to internal API paths
// so fetch() calls work correctly both locally and under a Vercel path rewrite.
export function apiPath(path: string): string {
  return `${BASE_PATH}${path}`;
}

// Prepends the basePath to a public asset (logo, image, etc.).
export function assetPath(path: string): string {
  return `${BASE_PATH}${path.startsWith('/') ? path : `/${path}`}`;
}

