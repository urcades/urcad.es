import type { CollectionEntry } from "astro:content";
import { getCollection } from "astro:content";
import MarkdownIt from "markdown-it";
import sanitizeHtml from "sanitize-html";

const parser = new MarkdownIt();

// Stream posts are held back from feeds until their publication day ends
// so same-day appends settle before subscribers receive them.
export async function getFilteredWriting(): Promise<
  CollectionEntry<"writing">[]
> {
  const posts = await getCollection("writing");

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const filtered = posts.filter((post) => {
    const isStreamPost = post.data.tags?.includes("stream");
    if (isStreamPost) {
      return new Date(post.data.pubDate) < today;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    const dateDifference = b.data.pubDate.getTime() - a.data.pubDate.getTime();
    return dateDifference !== 0 ? dateDifference : b.id.localeCompare(a.id);
  });
}

export function renderPostContent(body: string): string {
  if (!body) return "";
  try {
    const rendered = parser.render(body);
    return sanitizeHtml(rendered, {
      allowedTags: sanitizeHtml.defaults.allowedTags.concat(["img"]),
    });
  } catch {
    return "";
  }
}
