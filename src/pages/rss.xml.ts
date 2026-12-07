import rss from "@astrojs/rss";
import type { APIRoute } from "astro";
import { getFilteredWriting, renderPostContent } from "../lib/writing-api";

export const GET: APIRoute = async (context) => {
  const site = context.site ?? "https://www.urcad.es";

  try {
    const posts = await getFilteredWriting();

    return rss({
      title: "É. Urcades",
      description: "Ongoing Writing",
      site,
      items: posts.map((post) => ({
        title: post.data.title,
        pubDate: post.data.pubDate,
        description: post.data.description,
        content: renderPostContent(post.body ?? ""),
        link: `/writing/${post.id}/`,
      })),
    });
  } catch (error) {
    console.error("Error generating RSS feed:", error);
    return rss({
      title: "É. Urcades",
      description: "Ongoing Writing",
      site,
      items: [],
    });
  }
};
