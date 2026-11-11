// Plain-Markdown versions of the pages, for LLMs and AI assistants.
//
// The HTML pages are hard for an LLM to read: KaTeX turns every formula into hundreds of nested
// spans, and the boxes, page markers and source chips are custom markup. The Markdown versions
// keep the LaTeX source of the math, flatten our directives into plain Markdown, and make every
// link and figure URL absolute so the text still works after it is copied somewhere else.
//
// Used by src/pages/[...slug].md.ts (one .md file per page), src/pages/llms.txt.ts (index),
// src/pages/llms-full.txt.ts (everything in one file), src/llms-route.ts (the "Copy page"
// button) and src/components/Head.astro (<link rel="alternate">).
import { getCollection, type CollectionEntry } from 'astro:content';
import type { ImageMetadata } from 'astro';
import { parts } from './topics.mjs';
import katexMacros from './katex-macros.json';

type DocsEntry = CollectionEntry<'docs'>;

// ---------------------------------------------------------------------------
// URLs
// ---------------------------------------------------------------------------

const root = new URL(import.meta.env.BASE_URL.replace(/\/?$/, '/'), import.meta.env.SITE);

/** Absolute URL of a site path such as `/notes/qubits/` or `llms.txt`. */
export const absoluteUrl = (path: string) => new URL(path.replace(/^\//, ''), root).href;

/** Pages without a Markdown version: the splash home page (llms.txt replaces it) and the 404 page. */
const SKIP = new Set(['index', '404']);
export const hasMarkdown = (id: string) => !SKIP.has(id);

/** `notes/qubits` → `https://…/notes/qubits.md` */
export const markdownUrl = (id: string) => absoluteUrl(`${id}.md`);
export const htmlUrl = (id: string) => absoluteUrl(`${id}/`);

/** Root-relative site link (`/notes/qubits/#measuring-a-qubit`) → absolute link to the Markdown version. */
function siteLinkToMarkdown(link: string) {
	const [path, hash] = link.split('#');
	const id = path.replace(/^\/|\/$/g, '');
	const target = id && hasMarkdown(id) ? markdownUrl(id) : absoluteUrl('llms.txt');
	return hash ? `${target}#${hash}` : target;
}

// Figures are imported so that we get their published (hashed) URLs.
const figures = Object.fromEntries(
	Object.entries(import.meta.glob<ImageMetadata>('./assets/figures/*.png', { eager: true, import: 'default' })).map(
		([path, image]) => [path.split('/').pop()!, image]
	)
);

function figureUrl(src: string) {
	const image = figures[src.split('/').pop()!];
	return image ? new URL(image.src, import.meta.env.SITE).href : src;
}

// ---------------------------------------------------------------------------
// Markdown conversion
// ---------------------------------------------------------------------------

const BOXES: Record<string, string> = {
	definition: 'Definition',
	theorem: 'Theorem',
	example: 'Example',
	proof: 'Proof',
	exercise: 'Exercise',
	note: 'Note',
	tip: 'Tip',
	caution: 'Caution',
	danger: 'Warning',
};

const attributes = (text: string) => Object.fromEntries([...text.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));

/** Converts a page body (our Markdown dialect) into plain Markdown. Code blocks are left alone. */
export function toPlainMarkdown(body: string) {
	const out: string[] = [];
	let fence: string | null = null;

	for (const line of body.split('\n')) {
		const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
		if (fence) {
			out.push(line);
			if (fenceMatch && fenceMatch[1].startsWith(fence)) fence = null;
			continue;
		}
		if (fenceMatch) {
			fence = fenceMatch[1];
			out.push(line);
			continue;
		}

		const indent = line.match(/^\s*/)![0];
		const trimmed = line.trim();

		// ::pagebreak{lecture="3" page="5"}: where a handwritten page starts. Noise for a reader.
		if (/^::pagebreak\{.*\}$/.test(trimmed)) continue;

		// ::extag{sheet="4" exercise="2"}
		let m = trimmed.match(/^::extag\{(.*)\}$/);
		if (m) {
			const a = attributes(m[1]);
			out.push(`${indent}*Exercise sheet ${Number(a.sheet)}${a.exercise ? `, exercise ${a.exercise}` : ''}*`);
			continue;
		}

		// ::pagesources{label="Notes:" notes="/notes/x/" exercises="/exercises/y/"}
		m = trimmed.match(/^::pagesources\{(.*)\}$/);
		if (m) {
			const a = attributes(m[1]);
			const links = [
				a.notes && `[lecture notes on this topic](${siteLinkToMarkdown(a.notes)})`,
				a.exercises && `[exercises on this topic](${siteLinkToMarkdown(a.exercises)})`,
			].filter(Boolean);
			if (links.length) out.push(`${indent}*See also: ${links.join(', ')}.*`);
			continue;
		}

		// :::definition[Name] … :::   and Starlight asides (:::note[Title] … :::)
		m = trimmed.match(/^:::(\w+)(?:\[(.*)\])?(?:\{.*\})?$/);
		if (m && BOXES[m[1]]) {
			const [, type, label] = m;
			const title = !label ? BOXES[type] : type === 'theorem' ? label : `${BOXES[type]} (${label})`;
			out.push(`${indent}**${title}.**`);
			continue;
		}
		if (trimmed === ':::') {
			out.push('');
			continue;
		}

		out.push(
			line
				// ![alt](../../../assets/figures/L01-p14-1.png "w=468") → absolute image URL, no width hint
				// (alt text may itself contain brackets, e.g. "p0[000]+p1[111]")
				.replace(/!\[((?:[^[\]]|\[[^\]]*\])*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_, alt, src) => `![${alt}](${figureUrl(src)})`)
				// [text](/notes/x/) → absolute link to the Markdown version of that page
				.replace(/\]\((\/[^)\s]*)\)/g, (_, link) => `](${siteLinkToMarkdown(link)})`)
		);
	}

	return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

type Source = { lecture?: number; sheet?: number; pages: string };

function sourceLine(data: DocsEntry['data']) {
	const sources = (data.sources ?? []) as Source[];
	if (!sources.length) return '';
	const list = sources
		.map((s) => {
			const [a, b] = s.pages.split('-');
			const pages = b && b !== a ? `pages ${a}–${b}` : `page ${a}`;
			return s.lecture !== undefined ? `Lecture ${s.lecture}, ${pages}` : `Exercise sheet ${s.sheet}, ${pages}`;
		})
		.join('; ');
	const isNotes = sources.some((s) => s.lecture !== undefined);
	const how = isNotes
		? data.polished
			? 'Based on the handwritten lecture notes, with the wording edited for readability'
			: 'Transcribed from the handwritten lecture notes'
		: 'Taken from the exercise sheets of the course';
	const exercises = data.exercisesLink ? ` Exercises on this topic: ${siteLinkToMarkdown(data.exercisesLink)}` : '';
	return `*Source: ${list}. ${how}.${exercises}*`;
}

/** The page body as plain Markdown, preceded by its sources line (no title). Used by the "Copy page" button. */
export function pageBodyMarkdown(entry: DocsEntry) {
	const sources = sourceLine(entry.data);
	const body = toPlainMarkdown(entry.body ?? '');
	return sources ? `${sources}\n\n${body}` : body;
}

/** A complete standalone Markdown document for one page. */
export function pageMarkdown(entry: DocsEntry) {
	const { title, description } = entry.data;
	return [
		`# ${title}`,
		description ? `> ${description}` : '',
		`Web page: ${htmlUrl(entry.id)}`,
		pageBodyMarkdown(entry),
	]
		.filter(Boolean)
		.join('\n\n')
		.concat('\n');
}

// ---------------------------------------------------------------------------
// Site-wide index
// ---------------------------------------------------------------------------

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

export async function docsById() {
	const entries = await getCollection('docs');
	return new Map(entries.map((e) => [e.id, e]));
}

/** Pages in reading order, grouped like the sidebar. */
export async function orderedSections() {
	const byId = await docsById();
	const pick = (ids: string[]) => ids.map((id) => byId.get(id)).filter((e): e is DocsEntry => !!e);
	return [
		...parts.map((part: any, i: number) => ({
			title: `${ROMAN[i]}. ${part.label}`,
			summary: part.summary as string,
			entries: pick([
				...part.topics.map((t: { slug: string }) => `notes/${t.slug}`),
				...(part.exercises?.length ? [`exercises/${part.slug}`] : []),
			]),
		})),
		{
			title: 'Optional',
			summary: 'Background on the site itself.',
			entries: pick(['exercises', 'sources']),
		},
	];
}

const macroList = Object.keys(katexMacros)
	.filter((name) => name !== '\\textcircled')
	.map((name) => `\`${name}\``)
	.join(', ');

export const SITE_SUMMARY =
	'Unofficial student transcription of the handwritten lecture notes and exercise sheets of the course Introduction to Quantum Computing (lecturer: Maris Ozols), reorganised by topic. Not endorsed by the lecturer or the university.';

export const FORMAT_NOTES = `Every page below is plain Markdown. Notes on the format:

- Math is LaTeX: \`$…$\` inline, \`$$…$$\` display. Besides the usual \`\\ket\`, \`\\bra\` and \`\\braket\`, the notes use these macros: ${macroList}. \`\\ketbra{a}{b}\` is $|a\\rangle\\langle b|$, \`\\I\` is the identity matrix, and \`\\textcircled{0}\`, \`\\textcircled{1}\` are the deterministic states of a probabilistic bit.
- Figures (circuits, Bloch spheres, diagrams) are images cropped from the handwritten notes; each has alt text describing it.
- Each page starts with the lecture or exercise sheet, and the pages, it was transcribed from.
- The exercise pages contain the questions only, not solutions.`;

export async function llmsTxt() {
	const sections = await orderedSections();
	const lines = [
		'# Introduction to Quantum Computing: lecture notes and exercises',
		'',
		`> ${SITE_SUMMARY}`,
		'',
		FORMAT_NOTES,
		'',
		`The full text of every page, in reading order, is in one file: ${absoluteUrl('llms-full.txt')}`,
	];
	for (const section of sections) {
		lines.push('', `## ${section.title}`, '');
		if (section.title !== 'Optional') lines.push(section.summary, '');
		for (const e of section.entries)
			lines.push(`- [${e.data.title}](${markdownUrl(e.id)})${e.data.description ? `: ${e.data.description}` : ''}`);
	}
	return lines.join('\n') + '\n';
}

export async function llmsFullTxt() {
	const sections = await orderedSections();
	const pages = sections.flatMap((s) => s.entries).map((e) => pageMarkdown(e).replace(/^# /, '## ').replace(/\n(#{2,5}) /g, '\n#$1 '));
	return [
		'# Introduction to Quantum Computing: lecture notes and exercises',
		`> ${SITE_SUMMARY}`,
		FORMAT_NOTES,
		...pages.map((p) => `---\n\n${p.trim()}`),
	].join('\n\n') + '\n';
}
