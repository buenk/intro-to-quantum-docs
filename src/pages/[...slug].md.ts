// One plain-Markdown file per page, next to the HTML page: /notes/qubits/ → /notes/qubits.md
import type { APIRoute, GetStaticPaths } from 'astro';
import { getCollection, type CollectionEntry } from 'astro:content';
import { hasMarkdown, pageMarkdown } from '../llms';

export const getStaticPaths = (async () => {
	const entries = await getCollection('docs');
	return entries.filter((entry) => hasMarkdown(entry.id)).map((entry) => ({ params: { slug: entry.id }, props: { entry } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute<{ entry: CollectionEntry<'docs'> }> = ({ props }) =>
	new Response(pageMarkdown(props.entry), { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
