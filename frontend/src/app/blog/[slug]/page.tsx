import React, { cache } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import BlogSubNav from "@/components/BlogSubNav";
import BlogPostDetailClient from "./BlogPostDetailClient";
import { PostDetail, EmojiOut } from "@/types/api";
import { DEFAULT_OG_IMAGE, emojiIdsIn, excerpt } from "@/lib/text";

interface PageProps {
  params: Promise<{ slug: string }>;
}

// Har bir ochilish = 1 ko'rish. cache() metadata va sahifa bitta so'rovni ishlatishini ta'minlaydi
// (aks holda bitta ochilish 2 marta sanalardi), "no-store" esa har ochilishda backendga boradi.
const getPostData = cache(async function getPostData(slug: string): Promise<{
  post: PostDetail | null;
  emojis: EmojiOut[];
}> {
  const backendUrl = process.env.BACKEND_INTERNAL_URL || "http://127.0.0.1:8000";
  try {
    const [postRes, emojisRes] = await Promise.all([
      fetch(`${backendUrl}/api/v1/blog_posts/${slug}/`, {
        cache: "no-store",
      }),
      fetch(`${backendUrl}/api/v1/emojis/`, {
        next: { revalidate: 300 },
      }),
    ]);

    if (!postRes.ok) {
      return { post: null, emojis: [] };
    }

    const post: PostDetail = await postRes.json();
    const all: EmojiOut[] = emojisRes.ok ? await emojisRes.json() : [];
    // Only the emojis this post's text uses go into the page (the full list of ~1700 made every post
    // page ~230 KB); the reaction picker loads the full list itself when it is opened.
    const used = new Set(
      (post.content || []).flatMap((block) => (block.type === "text" ? emojiIdsIn(block.text) : []))
    );
    const emojis = all.filter((emoji) => used.has(emoji.id));

    return { post, emojis };
  } catch (err) {
    console.error("Failed to fetch post detail:", err);
    return { post: null, emojis: [] };
  }
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const { post } = await getPostData(slug);

  if (!post) {
    return {
      title: "Post Not Found",
      description: "The requested blog post could not be found.",
    };
  }

  // Description from the first text block, as plain text (no :e12: emoji codes or [link](url) markup)
  const firstTextBlock = post.content?.find((b) => b.type === "text") as { text: string } | undefined;
  const description =
    excerpt(firstTextBlock?.text || "", 160) || `Read ${post.title} on Bahodirbek's engineering blog.`;

  const canonicalUrl = `https://bahodirbek.uz/blog/${post.slug}`;
  // Link previews show the cover, else the first picture of the post, else the site's default image.
  const firstPicture = post.content?.find((b) => b.type === "image") as { url: string } | undefined;
  const previewImage = post.image || firstPicture?.url;
  const images = previewImage ? [{ url: previewImage, alt: post.title }] : [DEFAULT_OG_IMAGE];

  return {
    title: post.title,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: `${post.title} | bahodirbek.uz`,
      description,
      url: canonicalUrl,
      type: "article",
      publishedTime: post.published_at || undefined,
      modifiedTime: post.updated_at || undefined,
      authors: ["Bahodirbek"],
      tags: post.tags?.map((t) => t.name),
      images,
    },
    twitter: {
      card: "summary_large_image",
      title: `${post.title} | bahodirbek.uz`,
      description,
      images: previewImage ? [previewImage] : [DEFAULT_OG_IMAGE.url],
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

export default async function BlogPostDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const { post, emojis } = await getPostData(slug);

  if (!post) {
    notFound();
  }

  const canonicalUrl = `https://bahodirbek.uz/blog/${post.slug}`;
  const firstTextBlock = post.content?.find((b) => b.type === "text") as { text: string } | undefined;
  const description = excerpt(firstTextBlock?.text || "", 160) || undefined;
  const firstPicture = post.content?.find((b) => b.type === "image") as { url: string } | undefined;
  const previewImage = post.image || firstPicture?.url;

  // Article JSON-LD Structured Data
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    url: canonicalUrl,
    image: previewImage || "https://bahodirbek.uz/opengraph-image.png",
    description,
    datePublished: post.published_at,
    dateModified: post.updated_at || post.published_at,
    author: {
      "@type": "Person",
      name: "Bahodirbek",
      url: "https://bahodirbek.uz",
    },
    publisher: {
      "@type": "Organization",
      name: "bahodirbek.uz",
      logo: {
        "@type": "ImageObject",
        url: "https://bahodirbek.uz/icon.png",
      },
    },
    keywords: post.tags?.map((t) => t.name).join(", "),
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": canonicalUrl,
    },
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      {/* Article structured data for search engines */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Navigation bar with Back Link and Persistent Blog Sub-Nav */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border-color)] pb-4">
        <Link
          href="/blog"
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--text-muted)] hover:text-orange-500 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to all articles
        </Link>

        <BlogSubNav />
      </div>

      {/* Post Detail Interactive Client */}
      <BlogPostDetailClient post={post} availableEmojis={emojis} />
    </div>
  );
}
