import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { blogPostBySlug, blogPosts } from "@/lib/seo/blogPosts";
import { ServerJsonLd } from "@/components/seo/ServerJsonLd";
import { SITE_URL } from "@/lib/seo/site";

export function generateStaticParams() {
  return blogPosts.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = blogPostBySlug[slug];
  if (!post) return {};
  return {
    title: post.title,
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
    <main className="mx-auto max-w-3xl px-5 py-12 sm:py-16">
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
      <Link className="text-sm text-emerald-800 underline underline-offset-2" href="/blog">← All blog posts</Link>
      <p className="mt-8 text-sm font-medium uppercase tracking-wide text-emerald-800">{post.category}</p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight text-slate-900">{post.title}</h1>
      <p className="mt-3 text-sm text-slate-500">Updated {post.updatedAt}</p>
      <p className="mt-6 text-lg leading-8 text-slate-700">{post.introduction}</p>
      {post.sections.map((section) => (
        <section className="mt-9" key={section.heading}>
          <h2 className="text-2xl font-semibold text-slate-900">{section.heading}</h2>
          {section.paragraphs.map((paragraph) => <p className="mt-3 leading-7 text-slate-600" key={paragraph}>{paragraph}</p>)}
          {section.bullets && <ul className="mt-4 list-disc space-y-2 pl-6 leading-7 text-slate-600">{section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>}
        </section>
      ))}
      <section className="mt-10">
        <h2 className="text-2xl font-semibold text-slate-900">Frequently asked questions</h2>
        {post.faqs.map((faq) => (
          <details className="mt-3 rounded-lg border border-slate-200 p-4" key={faq.question}>
            <summary className="cursor-pointer font-medium text-slate-900">{faq.question}</summary>
            <p className="mt-3 leading-7 text-slate-600">{faq.answer}</p>
          </details>
        ))}
      </section>
      <section className="mt-10">
        <h2 className="text-xl font-semibold text-slate-900">Sources</h2>
        <ul className="mt-3 list-disc space-y-2 pl-6 text-slate-600">
          {post.sources.map((source) => <li key={source.url}><a className="underline underline-offset-2" href={source.url} rel="noreferrer" target="_blank">{source.title}</a></li>)}
        </ul>
      </section>
    </main>
  );
}
