import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarDays, FileText } from "lucide-react";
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
    <main className="bg-slate-50">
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
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-emerald-700">DigiCyberCafe journal</p>
          <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-tight text-slate-950 sm:text-5xl">
            Practical guides for <span className="text-emerald-800">smarter file preparation</span>
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-600">
            Clear comparisons and checklists for PDF limits, target-KB compression, image preparation and browser document workflows.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
        <div className="mb-7 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">Latest articles</p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-950">Browse by topic</h2>
          </div>
          <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-500">{blogPosts.length} guides</span>
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          {blogPosts.map((post, index) => (
            <Link
              className="group relative flex min-h-72 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-7 shadow-sm transition duration-300 hover:-translate-y-1 hover:border-emerald-300 hover:shadow-[0_18px_45px_-24px_rgba(6,95,70,0.55)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2"
              href={`/blog/${post.slug}`}
              key={post.slug}
            >
              <div className="absolute inset-x-0 top-0 h-1 origin-left scale-x-0 bg-emerald-700 transition-transform duration-300 group-hover:scale-x-100" />
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                  <FileText size={13} /> {post.category}
                </span>
                <span className="text-xs font-semibold text-slate-400">{String(index + 1).padStart(2, "0")}</span>
              </div>
              <h2 className="mt-6 max-w-xl text-2xl font-semibold leading-tight tracking-tight text-slate-950 transition-colors group-hover:text-emerald-800">
                {post.title}
              </h2>
              <p className="mt-4 leading-7 text-slate-600">{post.excerpt}</p>
              <div className="mt-auto flex items-center justify-between gap-4 pt-7">
                <span className="inline-flex items-center gap-2 text-xs text-slate-500"><CalendarDays size={14} /> Updated {post.updatedAt}</span>
                <span className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition group-hover:bg-emerald-900">
                  Read article <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
