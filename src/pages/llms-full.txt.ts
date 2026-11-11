// /llms-full.txt: every page as Markdown, in reading order, in one file.
import type { APIRoute } from 'astro';
import { llmsFullTxt } from '../llms';

export const GET: APIRoute = async () =>
	new Response(await llmsFullTxt(), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
