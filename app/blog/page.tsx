import type { Metadata } from "next";
import Link from "next/link";
import { blogPosts } from "@/lib/seo/blogPosts";
import { ServerJsonLd } from "@/components/seo/ServerJsonLd";
import { SITE_URL } from "@/lib/seo/site";

export const metadata: Metadata = {
  title: "PDF and Image Tools Guides",
  description: "Practical DigiCyberCafe articles about PDF alternatives, target-KB compression, image preparation and browser document tools.",
  alternates: { canonical: "/blog" },
};

export default function BlogPage() {
  return (
    <main className="mx-auto max-w-5xl px-5 py-12 sm:py-16">
      <ServerJsonLd data={{
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: "DigiCyberCafe PDF and Image Tools Blog",
        url: `${SITE_URL}/blog`,
        isPartOf: { "@type": "WebSite", name: "DigiCyberCafe", url: SITE_URL },
        hasPart: blogPosts.map((post) => ({
          "@type": "BlogPosting",
          headline: post.title,
          description: post.description,
          url: `${SITE_URL}/blog/${post.slug}`,
        })),
      }} />
      <p className="text-sm font-medium uppercase tracking-wide text-emerald-800">DigiCyberCafe blog</p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight text-slate-900">Practical guides for PDF and image tools</h1>
      <p className="mt-4 max-w-3xl leading-7 text-slate-600">
        Tailored comparisons and checklists for target-KB files, browser document workflows and official form requirements.
      </p>
      <div className="mt-9 grid gap-5 md:grid-cols-2">
        {blogPosts.map((post) => (
          <article className="rounded-xl border border-slate-200 bg-white p-6" key={post.slug}>
            <p className="text-xs font-medium uppercase tracking-wide text-emerald-700">{post.category}</p>
            <h2 className="mt-2 text-xl font-semibold text-slate-900">
              <Link className="hover:text-emerald-800 hover:underline" href={`/blog/${post.slug}`}>{post.title}</Link>
            </h2>
            <p className="mt-3 leading-7 text-slate-600">{post.excerpt}</p>
            <Link className="mt-4 inline-block text-sm font-medium text-emerald-800 underline underline-offset-2" href={`/blog/${post.slug}`}>Read article</Link>
          </article>
        ))}
      </div>
    </main>
  );
}
