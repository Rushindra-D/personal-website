import publishedPoems from "./poems.json" with { type: "json" };

export interface Poem {
  id: string;
  slug: string;
  title: string;
  content: string;
  signature: string;
  excerpt: string;
  featured?: boolean;
  status?: "published" | "draft" | "archived";
  publishedAt?: string;
  updatedAt?: string;
}

export const poems: Poem[] = publishedPoems as Poem[];
export default poems;
