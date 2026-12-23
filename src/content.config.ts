import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { z } from 'astro/zod';
import { readFileSync, readdirSync } from 'node:fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const itemsDir = join(__dirname, '../data/ideas_project_assets');

const assetsLoader = defineCollection({
  loader: async () => {
    const files = readdirSync(itemsDir).filter((f) => f.endsWith('.json')).sort((a, b) => a.localeCompare(b));
    return files.map((file) => {
      const raw = JSON.parse(readFileSync(join(itemsDir, file), 'utf-8'));
      return {
        id: String(raw.id),
        Title: raw.Title,
        Creator: raw.Creator ?? [],
        Contributor: raw.Contributor ?? [],
        Institution: raw.Institution ?? [],
        Source: raw.Source,
        Rights: raw.Rights,
        Subject: raw.Subject ?? [],
        Language: raw.Language ?? [],
        Country: raw.Country ?? [],
        Region: raw.Region,
        Latitude: raw.Latitude,
        Longitude: raw.Longitude,
        Date: raw.Date,
        Coverage: raw.Coverage ?? [],
        Type: raw.Type,
        Dimensions: raw.Dimensions,
        Collection: raw.Collection,
        filename: raw.filename,
        description: raw.description,
        slug: raw.slug,
      };
    });
  },
  schema: z.object({
    Title: z.string(),
    Creator: z.array(z.string()).default([]),
    Contributor: z.array(z.string()).default([]),
    Institution: z.array(z.string()).default([]),
    Source: z.string().optional(),
    Rights: z.string().optional(),
    Subject: z.array(z.string()).default([]),
    Language: z.array(z.string()).default([]),
    Country: z.array(z.string()).default([]),
    Region: z.string().optional(),
    Latitude: z.string().optional(),
    Longitude: z.string().optional(),
    Date: z.string().optional(),
    Coverage: z.array(z.string()).default([]),
    Type: z.string().optional(),
    Dimensions: z.string().optional(),
    Collection: z.string().optional(),
    id: z.string(),
    filename: z.array(z.string()).optional(),
    description: z.string().optional(),
    slug: z.string(),
  }),
});

const secondaryCollection = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/secondary' }),
  schema: z.object({
    title: z.string(),
    date: z.string(),
    type: z.string(),
    contributor: z.array(z.string()).default([]),
    institution: z.array(z.string()).default([]),
    region: z.string(),
    discipline: z.string(),
    'course-level': z.union([z.string(), z.number()]).optional(),
    tags: z.array(z.string()).default([]),
    excerpt: z.string().optional(),
    youtubeId: z.string().optional(),
  }),
});

export const collections = { assets: assetsLoader, secondary: secondaryCollection };
