// Starlight route middleware: the theme's "Copy page" button copies `entry.body`. Give it the
// plain-Markdown version of the page (see src/llms.ts) instead of our raw Markdown dialect, whose
// directives and relative figure paths mean nothing outside the site. The page itself is already
// rendered by the time this runs, so changing `body` only affects the button.
import { defineRouteMiddleware } from '@astrojs/starlight/route-data';
import { hasMarkdown, pageBodyMarkdown } from './llms';

export const onRequest = defineRouteMiddleware((context) => {
	const route = context.locals.starlightRoute;
	if (!hasMarkdown(route.entry.id)) return;
	route.entry = { ...route.entry, body: pageBodyMarkdown(route.entry) };
});
