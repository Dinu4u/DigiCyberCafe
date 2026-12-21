import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { blogPostBySlug, blogPosts } from "@/lib/seo/blogPosts";
import { ServerJsonLd } from "@/components/seo/ServerJsonLd";
import { SITE_URL } from "@/lib/seo/site";
import { BlogArticleView } from "./BlogArticleView";

export function generateStaticParams() {
  return blogPosts.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = blogPostBySlug[slug];
  if (!post) return {};
  return {
    title: post.slug === "ilovepdf-alternative"
      ? { absolute: "Best iLovePDF Alternative (2026): Free PDF Tools, No Upload Required" }
      : post.title,
    description: post.description,
    keywords: post.keywords,
    alternates: { canonical: `/blog/${post.slug}` },
  };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = blogPostBySlug[slug];
  if (!post) notFound();
  const url = `${SITE_URL}/blog/${post.slug}`;

  return (
    <>
      <ServerJsonLd data={{
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        headline: post.title,
        description: post.description,
        datePublished: post.publishedAt,
        dateModified: post.updatedAt,
        mainEntityOfPage: url,
        author: { "@type": "Organization", name: "DigiCyberCafe" },
        publisher: { "@type": "Organization", name: "DigiCyberCafe", url: SITE_URL },
      }} />
      <ServerJsonLd data={{
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: post.faqs.map((faq) => ({ "@type": "Question", name: faq.question, acceptedAnswer: { "@type": "Answer", text: faq.answer } })),
      }} />
      <BlogArticleView post={post} />
    </>
  );
}
