import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';
import { ARTICLE_CATEGORIES } from './data/categories';
const blog = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/blog' }),
  schema: z.object({
    title: z.string(), description: z.string(), date: z.coerce.date(),
    // Optional genuine last-update date: set by hand only when the article's content really changes (never automatic).
    updated: z.coerce.date().optional(),
    // One primary category from src/data/categories.ts; any number of free-form tags.
    category: z.enum(ARTICLE_CATEGORIES), cover: z.string().optional(),
    // Optional clickable areas over the cover image (percent of the image), e.g. a roadmap whose cards link out.
    coverLinks: z.array(z.object({ label: z.string(), href: z.string().url(), left: z.number(), top: z.number(), width: z.number(), height: z.number() })).optional(), tags: z.array(z.string()).default([]),
    // Optional MP4 shown in place of the cover image at the top of the article (root-relative, e.g. /blog-images/<slug>/demo.mp4); the cover becomes its poster.
    coverVideo: z.string().optional(),
    // Use the cover only on the article cards, not as the banner at the top of the article itself (for articles that open straight into their own visual).
    coverCardOnly: z.boolean().default(false),
    readingMinutes: z.number().optional(), draft: z.boolean().default(false),
    // Show this article in the "Featured Article" section of /blog/ (see featuredPost in src/data/blog.ts).
    featured: z.boolean().default(false),
  }),
});
export const collections = { blog };
