// /llms.txt (https://llmstxt.org): an index of the site for LLMs, linking to the Markdown version of every page.
import type { APIRoute } from 'astro';
import { llmsTxt } from '../llms';

export const GET: APIRoute = async () =>
	new Response(await llmsTxt(), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
