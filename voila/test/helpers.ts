// Test helpers: the real knowledge base from the last site build (dist/voila/knowledge.json) and the eval dataset.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { loadIndex, type Index } from '../../src/assistant/retrieval.ts';
import type { ChatRequest } from '../src/types.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const kPath = path.join(root, 'dist', 'voila', 'knowledge.json');

let ix: Index | null = null;
export function knowledgeIndex(): Index {
  if (!existsSync(kPath)) throw new Error('Run `npm run build` first: dist/voila/knowledge.json is missing.');
  return (ix ??= loadIndex(JSON.parse(readFileSync(kPath, 'utf8'))));
}

export interface Case { id: string; cat: string; q: string; route?: string; routerRoute?: string; mode?: string; expectDocs?: string[]; expectPatterns?: string[]; live?: boolean }
export const dataset: Case[] = JSON.parse(readFileSync(path.join(root, 'voila', 'eval', 'dataset.json'), 'utf8')).cases;

export const req = (message: string, extra: Partial<ChatRequest> = {}): ChatRequest => ({ v: 2, message, history: [], page: { path: '/', type: 'home' }, lang: 'en', ...extra });
