// Markdown version: 5. When src/lib/remark-photos.mjs, remark-refs.mjs or remark-tools.mjs changes, raise this number: any change in
// this file makes the build render every page again (otherwise a cached build can keep the old photo or note look).
import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';

// The CMS writes an empty optional field as '' (or null). These helpers treat that as "not set"
// so an empty field can never stop the build.
const blank = (v: unknown) => (v === null || v === '' ? undefined : v);
const optionalDate = z.preprocess(blank, z.coerce.date().optional());
const optionalText = z.preprocess(blank, z.string().optional());
const optionalBool = z.preprocess(blank, z.boolean().optional());
// Crop focus (3 × 3 grid): which part of a cropped photo stays visible
const FOCUS = ['top-left', 'top', 'top-right', 'left', 'center', 'right', 'bottom-left', 'bottom', 'bottom-right'] as const;
// The heading photo: one photo on the right of the heading (and at the bottom of the cards).
// Every part is optional; without a photo nothing shows. The intro and main text are the photo's own,
// shown in the big photo view when someone clicks it.
const cover = z.preprocess(blank, z.object({
  image: optionalText,
  alt: optionalText,
  source: z.preprocess(blank, z.enum(['own', 'ai', 'external']).optional()),
  credit: optionalText,
  intro: optionalText,
  body: optionalText,
  // D2: "Wide across the screen" = a band above the title on computers (phones: as a normal heading photo)
  layout: z.preprocess(blank, z.enum(['side', 'wide']).optional()),
  height: z.preprocess(blank, z.enum(['low', 'medium', 'high']).optional()),
  focus: z.preprocess(blank, z.enum(FOCUS).optional()),   // which part stays visible when the photo is cropped
}).optional());

// The same fields on pages, articles and stories (see the CMS form order):
// title, search description, intro, dates, notice (none / coming soon / nothing here yet), message.
const shared = {
  description: optionalText,            // for search engines; the intro is used when this is empty
  intro: optionalText,                  // the introduction text under the title
  showDate: optionalBool,               // show "Published ..." under the title
  showUpdated: optionalBool,            // show "Updated ..." under the title
  updated: optionalDate,
  cover,                                // the heading photo
  notice: z.preprocess(blank, z.enum(['none', 'coming', 'empty']).optional()),
  comingSoon: optionalBool,             // older switch, still understood
  comingSoonMessage: optionalText,      // the sentence on the notice card
  titlePosition: z.preprocess(blank, z.enum(['left', 'center', 'right']).optional()),   // where the title sits (empty = the default)
};

// The colours a label can have. The colours themselves are defined in global.css.
// (Labels used fixed colour names before; those old names still work, see colorOf() in src/lib/content.ts.)

// Labels: one file per label, edited like a page (src/content/labels for the Knowledge Center,
// src/content/gallery-labels for the Gallery). The colour and menu order are on top of the page fields.
const labelFields = {
  name: z.string(),                     // the label's title
  color: z.string().default('#1596e0'),
  order: z.coerce.number().default(50),
  description: optionalText,            // for search engines
  intro: optionalText,                  // the introduction text under the title
  showDate: optionalBool,               // show "Published ..." under the title
  date: optionalDate,
  cover,                                // the heading photo
  notice: z.preprocess(blank, z.enum(['none', 'coming', 'empty']).optional()),
  comingSoonMessage: optionalText,      // the sentence on the notice card
  titlePosition: z.preprocess(blank, z.enum(['left', 'center', 'right']).optional()),   // where the title sits (empty = the default)
};
const labels = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/labels' }),
  schema: z.object(labelFields),
});
const galleryLabels = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/gallery-labels' }),
  schema: z.object(labelFields),
});

// Articles: each one points to one or more labels
const guides = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/guides' }),
  schema: z.object({
    title: z.string(),
    // Label ids. An article may have none (it then only shows under "All").
    labels: z.array(z.string()).default([]),
    date: z.coerce.date(),
    ...shared,
  }),
});

const journal = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/journal' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    ...shared,
    milestone: optionalBool,             // a wooden milestone board on the river (Fishy Stories page)
    milestoneText: optionalText,         // the text on the board
    signoff: optionalText,               // the handwritten line at the end ("Stay fishy," when empty)
  }),
});

const shops = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/shops' }),
  schema: z.object({
    name: z.string(),
    city: z.string(),
    types: z.array(z.string()).default([]),
    url: optionalText,
    note: optionalText,
  }),
});

// Pages: every page of the site (built-in and new), with its text and where its link shows (menu + position)
const pages = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/pages' }),
  schema: z.object({
    title: z.string(),
    menu: z.preprocess(blank, z.enum(['header', 'footer', 'both', 'none']).default('none')),
    position: z.preprocess(blank, z.coerce.number().default(100)),
    footerPosition: z.preprocess(blank, z.coerce.number().default(100)),
    date: optionalDate,
    formNote: optionalText,               // Contact page: the note under the form
    ...shared,
  }),
});

// Gallery: one entry = a title, the usual head fields, one or more photos and a main text.
// The Gallery page lists them by publishing date, newest first.
// Photos live in public/images/uploads; here we only store the path and the alt text.
const gallery = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/gallery' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    // Same head fields as articles and stories (no notice: a photo post always has its photos).
    description: optionalText,
    intro: optionalText,
    showDate: optionalBool,
    showUpdated: optionalBool,
    updated: optionalDate,
    // Gallery label ids (the Gallery labels, not the Knowledge Center labels). All photos of the entry share them.
    labels: z.array(z.string()).default([]),
    // Gallery mosaic: the tile size (empty / auto = random but fixed) and which part of the first photo stays visible
    tile: z.preprocess(blank, z.enum(['auto', 'small', 'wide', 'tall', 'big']).optional()),
    focus: z.preprocess(blank, z.enum(FOCUS).optional()),
    photos: z
      .array(z.object({
        image: z.string(),
        alt: z.string().min(1, 'Describe what is in the photo'),
        // Where the photo comes from. Shown as a coloured label.
        source: z.preprocess(blank, z.enum(['own', 'ai', 'external']).optional()),
        credit: optionalText,
      }))
      .min(1),
  }),
});

// Important notes: shown in a panel on the home page, only while at least one exists.
const notices = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/notices' }),
  schema: z.object({
    title: z.string(),
    type: z.enum(['Correction', 'Site update', 'Policy', 'Other']).default('Other'),
    date: z.coerce.date(),
  }),
});


// Tools (/tools/): one entry per tool. The tool itself (its values and results) is code (src/lib/tools.ts);
// the texts and the tips come from here. The file name is the tool's id and must not change.
const TIP_COLOURS = ['none', 'yellow', 'green', 'orange', 'blue'] as const;
const tools = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/tools' }),
  schema: z.object({
    title: z.string(),
    line: optionalText,
    intro: optionalText,
    description: optionalText,
    position: z.preprocess(blank, z.coerce.number().optional()),
    tips: z.preprocess((v) => (v == null ? [] : v), z.array(z.object({
      kind: z.preprocess(blank, z.enum(['note', 'article', 'story']).default('note')),
      text: optionalText,
      colour: z.preprocess(blank, z.enum(TIP_COLOURS).default('none')),
      article: optionalText,
      story: optionalText,
    }))),
  }),
});

export const collections = { labels, galleryLabels, guides, journal, shops, pages, gallery, notices, tools };
