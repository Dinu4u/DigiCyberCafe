"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Check,
  CheckCircle2,
  ChevronRight,
  Cloud,
  Copy,
  Download,
  FileText,
  Laptop,
  Link2,
  MemoryStick,
  ShieldCheck,
  UploadCloud,
  AlertTriangle,
  CloudOff,
  Gavel,
  HeartPulse,
  Landmark,
  Ruler,
  SlidersHorizontal,
} from "lucide-react";
import type { BlogPost } from "@/lib/seo/blogPosts";

const sectionId = (heading: string) =>
  heading.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const relatedTools = [
  { title: "Target KB Resizer", description: "Set a strict KB or MB target for PDFs and images.", href: "/tools/target-kb-file-resizer", icon: Download },
  { title: "PDF Workspace", description: "Merge, split and prepare supported PDF documents.", href: "/tools/pdf", icon: FileText },
  { title: "Image to PDF", description: "Turn supported images into a PDF.", href: "/tools/image-to-pdf", icon: MemoryStick },
];

export function BlogArticleView({ post }: { post: BlogPost }) {
  const [progress, setProgress] = useState(0);
  const [activeSection, setActiveSection] = useState(sectionId(post.sections[0]?.heading || "article"));
  const [cloudMode, setCloudMode] = useState(false);
  const [targetSize, setTargetSize] = useState(200);
  const [targetUnit, setTargetUnit] = useState<"KB" | "MB">("KB");
  const [copyLabel, setCopyLabel] = useState("Copy link");
  const faqRefs = useRef<HTMLDetailsElement[]>([]);

  useEffect(() => {
    const update = () => {
      const documentHeight = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(documentHeight > 0 ? Math.min(100, Math.max(0, Math.round((window.scrollY / documentHeight) * 100))) : 0);
      let current = sectionId(post.sections[0]?.heading || "article");
      for (const section of post.sections) {
        const element = document.getElementById(sectionId(section.heading));
        if (element && element.getBoundingClientRect().top <= 180) current = sectionId(section.heading);
      }
      if (document.getElementById("faq") && document.getElementById("faq")!.getBoundingClientRect().top <= 180) current = "faq";
      setActiveSection(current);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [post.sections]);

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopyLabel("Link copied");
      window.setTimeout(() => setCopyLabel("Copy link"), 1800);
    } catch {
      setCopyLabel("Copy unavailable");
    }
  };

  const kbTotal = targetUnit === "MB" ? targetSize * 1024 : targetSize;
  const isTight = kbTotal <= 25;

  return (
    <main className="min-h-screen bg-[#faf9f6] text-[#1c1917]">
      <div className="fixed inset-x-0 top-0 z-50 h-1 bg-[#efece6]" aria-hidden="true">
        <div className="h-full bg-[#254b38] transition-[width]" style={{ width: `${progress}%` }} />
      </div>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        <div className="grid items-start gap-8 lg:grid-cols-12">
          <aside className="order-2 lg:order-1 lg:col-span-4">
            <div className="space-y-5 lg:sticky lg:top-24">
              <div className="rounded-xl border border-[#e2ddd5] bg-[#f5f3ee] p-4">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-[#1c1917]">On this page</p>
                  <span className="font-mono text-xs tabular-nums text-[#78716c]">{progress}%</span>
                </div>
                <nav aria-label="Table of contents" className="mt-4 space-y-1">
                  {post.sections.map((section) => {
                    const id = sectionId(section.heading);
                    return (
                      <a
                        className={`flex items-center gap-2 rounded-lg px-2 py-2 text-sm transition ${activeSection === id ? "font-semibold text-[#254b38]" : "text-[#57534e] hover:text-[#254b38]"}`}
                        href={`#${id}`}
                        key={section.heading}
                      >
                        <span className={`h-2 w-2 rounded-full ${activeSection === id ? "bg-[#254b38]" : "bg-[#d6d3d1]"}`} />
                        {section.heading}
                      </a>
                    );
                  })}
                  <a className={`flex items-center gap-2 rounded-lg px-2 py-2 text-sm ${activeSection === "faq" ? "font-semibold text-[#254b38]" : "text-[#57534e] hover:text-[#254b38]"}`} href="#faq"><span className={`h-2 w-2 rounded-full ${activeSection === "faq" ? "bg-[#254b38]" : "bg-[#d6d3d1]"}`} />FAQs</a>
                </nav>
              </div>

              <div className="space-y-2">
                <p className="text-sm font-semibold text-[#1c1917]">More offline tools</p>
                {relatedTools.map((tool) => (
                  <Link className="group flex items-start justify-between gap-3 rounded-xl border border-[#e2ddd5] bg-white p-4 transition hover:border-[#78716c] hover:bg-[#f5f3ee]" href={tool.href} key={tool.title}>
                    <tool.icon size={18} className="mt-0.5 shrink-0 text-[#0f766e]" />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-[#1c1917]">{tool.title}</p>
                      <p className="mt-1 text-sm leading-5 text-[#57534e]">{tool.description}</p>
                    </div>
                    <ChevronRight size={17} className="shrink-0 text-[#78716c] transition-transform group-hover:translate-x-1" />
                  </Link>
                ))}
              </div>

              <div className="rounded-xl border border-[#e2ddd5] bg-white p-5 shadow-sm">
                <p className="font-mono text-xs tracking-wider text-[#78716c]">01 / FILE & TARGET</p>
                <h3 className="mt-2 text-xl font-semibold">Choose your limit</h3>
                <div className="mt-4 rounded-xl border-2 border-dashed border-[#d6d1c9] bg-[#faf9f6] p-5 text-center">
                  <Download size={24} className="mx-auto text-[#0f766e]" />
                  <p className="mt-2 text-sm font-semibold">Drop an image or PDF here</p>
                  <p className="mt-1 text-xs text-[#78716c]">JPEG, PNG, WebP or PDF · up to 100 MB</p>
                </div>
                <label className="mt-4 grid gap-2 text-sm font-semibold">Target size
                  <div className="flex gap-2">
                    <input type="number" min={1} value={targetSize} onChange={(event) => setTargetSize(Number(event.target.value) || 0)} className="min-w-0 flex-1 rounded-lg border border-[#d6d1c9] px-3 py-2.5" />
                    <select value={targetUnit} onChange={(event) => setTargetUnit(event.target.value as "KB" | "MB")} className="rounded-lg border border-[#d6d1c9] px-3">
                      <option value="KB">KB</option>
                      <option value="MB">MB</option>
                    </select>
                  </div>
                </label>
                <Link href="/tools/target-kb-file-resizer" className="mt-4 flex items-center justify-center gap-2 rounded-lg bg-[#0f766e] px-4 py-3 text-sm font-semibold text-white hover:bg-[#0f524c]">
                  <Check size={17} /> Open resizer
                </Link>
                <div className={`mt-3 flex items-center gap-2 rounded-lg border p-3 text-xs ${isTight ? "border-amber-300 bg-amber-50 text-amber-900" : "border-teal-200 bg-teal-50 text-teal-900"}`}>
                  {isTight ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} />}
                  <span>{isTight ? "Very tight limit—check legibility" : "Suitable target range"}</span>
                </div>
              </div>

              <div className="rounded-xl border border-[#e2ddd5] bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#78716c]">Topics</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {post.keywords.map((keyword) => <span className="rounded-full border border-[#e2ddd5] bg-[#f5f3ee] px-2.5 py-1 text-xs text-[#57534e]" key={keyword}>{keyword}</span>)}
                </div>
              </div>
            </div>
          </aside>

          <article className="order-1 lg:order-2 lg:col-span-8">
            <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-[#78716c]">
              <Link href="/blog" className="inline-flex items-center gap-1 rounded-full border border-[#e2ddd5] bg-white px-3 py-1.5 hover:text-[#254b38]"><ArrowLeft size={14} /> Blog</Link>
              <ChevronRight size={14} />
              <span>Blog</span>
            </nav>

            <header className="mt-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#254b38]">{post.category}</p>
                <span className="inline-flex items-center gap-2 rounded-full bg-[#ccfbf1] px-3 py-1.5 text-xs font-semibold text-[#0f524c]"><ShieldCheck size={14} />100% local workflow</span>
              </div>
              <h1 className="mt-5 text-balance text-4xl font-bold leading-tight tracking-tight text-[#1c1917] sm:text-5xl">{post.title}</h1>
              <p className="mt-5 text-lg leading-8 text-[#57534e]">{post.description}</p>
              <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-y border-[#e2ddd5] py-4">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-[#e7efe9] font-semibold text-[#254b38]">DC</span>
                  <div><p className="font-semibold">DigiCyberCafe Editorial</p><p className="text-sm text-[#78716c]">Updated {post.updatedAt} · Practical guide</p></div>
                </div>
                <button type="button" onClick={() => void copyText(typeof window === "undefined" ? "" : window.location.href)} className="inline-flex items-center gap-2 rounded-full border border-[#e2ddd5] bg-white px-3 py-2 text-sm font-semibold hover:border-[#254b38]"><Link2 size={16} />{copyLabel}</button>
              </div>
            </header>

            <p className="mt-8 text-lg leading-8 text-[#1c1917]">{post.introduction}</p>

            {post.slug === "ilovepdf-alternative" && (
              <>
                <section className="mt-10 rounded-2xl border border-[#e2ddd5] bg-white p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div><h2 className="text-xl font-semibold">See where your document goes</h2><p className="mt-1 text-sm text-[#78716c]">Compare local browser and cloud upload workflows.</p></div>
                    <div className="rounded-full border border-[#e2ddd5] bg-[#f5f3ee] p-1">
                      <button type="button" onClick={() => setCloudMode(false)} className={`rounded-full px-3 py-2 text-xs font-semibold ${!cloudMode ? "bg-[#0f766e] text-white" : "text-[#57534e]"}`}>DigiCyberCafe</button>
                      <button type="button" onClick={() => setCloudMode(true)} className={`rounded-full px-3 py-2 text-xs font-semibold ${cloudMode ? "bg-[#254b38] text-white" : "text-[#57534e]"}`}>Cloud PDF site</button>
                    </div>
                  </div>
                  <div className="mt-5 grid gap-3 sm:grid-cols-3">
                    {(cloudMode
                      ? [{ Icon: UploadCloud, title: "1. Internet upload", text: "File leaves the device over the network." }, { Icon: Cloud, title: "2. Remote server", text: "Processed on cloud infrastructure." }, { Icon: Download, title: "3. Re-download", text: "Returned after server processing." }]
                      : [{ Icon: Laptop, title: "1. Your device", text: "Choose the document on your device." }, { Icon: MemoryStick, title: "2. Browser memory", text: "Supported processing stays local." }, { Icon: Download, title: "3. Save locally", text: "Download the result directly." }]
                    ).map((step) => (
                      <div className="rounded-xl border border-[#e2ddd5] bg-[#faf9f6] p-4" key={step.title}><step.Icon size={21} className={cloudMode ? "text-[#254b38]" : "text-[#0f766e]"} /><p className="mt-3 font-semibold">{step.title}</p><p className="mt-1 text-sm leading-6 text-[#57534e]">{step.text}</p></div>
                    ))}
                  </div>
                </section>

              </>
            )}

            {post.sections.map((section) => {
              const id = sectionId(section.heading);
              if (post.slug === "ilovepdf-alternative" && section.heading === "Why Look for an iLovePDF Alternative?") {
                return (
                  <section className="scroll-mt-24 py-10" id={id} key={section.heading}>
                    <h2 className="text-3xl font-semibold tracking-tight">Why Look for an iLovePDF Alternative?</h2>
                    <p className="mt-4 text-lg leading-8 text-[#57534e]">{section.paragraphs[0]}</p>
                    <div className="mt-6 divide-y divide-[#e2ddd5] border-y border-[#e2ddd5]">
                      {[
                        { Icon: CloudOff, title: "Server uploads", text: "Files leave your phone or PC and are processed on cloud servers before being deleted." },
                        { Icon: SlidersHorizontal, title: "Tool & batch caps", text: "The free web plan limits batch sizes and file sizes, includes ads, and gates advanced OCR, AI tools, and desktop/mobile apps behind a paid subscription." },
                        { Icon: Ruler, title: "No target-KB precision for portals", text: "Indian government and exam portals often demand strict ceilings like under 200 KB or between 20 KB and 50 KB." },
                      ].map(({ Icon, title, text }) => (
                        <div className="flex gap-4 py-5" key={title}>
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#e7efe9] text-[#254b38]"><Icon size={18} /></span>
                          <div><h3 className="font-semibold">{title}</h3><p className="mt-1 leading-7 text-[#57534e]">{text}</p></div>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              }
              if (post.slug === "ilovepdf-alternative" && section.heading === "What You Should Keep Offline") {
                return (
                  <section className="scroll-mt-24 py-10" id={id} key={section.heading}>
                    <h2 className="text-3xl font-semibold tracking-tight">What You Should Keep Offline (Sensitivity Checklist)</h2>
                    <p className="mt-4 text-lg leading-8 text-[#57534e]">Before uploading any document to a cloud PDF tool, pause if it contains:</p>
                    <div className="mt-5 rounded-2xl border border-[#e2ddd5] bg-[#f5f3ee] p-5">
                      <div className="grid gap-5 sm:grid-cols-2">
                        {[
                          { Icon: BadgeCheck, title: "Government IDs", text: "Aadhaar, PAN, passport, voter ID" },
                          { Icon: Landmark, title: "Bank statements", text: "ITRs or unredacted financial records" },
                          { Icon: HeartPulse, title: "Medical records", text: "Insurance policies and health records" },
                          { Icon: Gavel, title: "Signed legal contracts", text: "Court filings and agreements" },
                        ].map(({ Icon, title, text }) => (
                          <div className="flex gap-3" key={title}><Icon size={19} className="mt-0.5 shrink-0 text-[#254b38]" /><div><p className="font-semibold">{title}</p><p className="mt-1 text-sm leading-6 text-[#57534e]">{text}</p></div></div>
                        ))}
                      </div>
                      <div className="mt-5 flex items-center gap-2 border-t border-[#d9dfda] pt-4 text-sm font-semibold text-[#254b38]"><ShieldCheck size={17} />Keep these files on your device—process locally in your browser.</div>
                    </div>
                    <p className="mt-5 leading-8 text-[#57534e]">With DigiCyberCafe's <Link className="font-semibold text-[#254b38] underline" href="/tools/target-kb-file-resizer">Target KB File Resizer</Link>, suitable compression happens directly in your browser's memory.</p>
                  </section>
                );
              }
              if (post.slug === "ilovepdf-alternative" && section.heading === "How to Compress a PDF Under 200 KB Without Uploading") {
                return (
                  <section className="scroll-mt-24 py-10" id={id} key={section.heading}>
                    <div className="flex items-start justify-between gap-4">
                      <h2 className="text-3xl font-semibold tracking-tight">How to Compress a PDF Under 200 KB Without Uploading</h2>
                      <button type="button" onClick={() => void copyText("1. Open Target KB File Resizer.\n2. Drop a PDF or image.\n3. Enter the target size and select KB or MB.\n4. Compress, preview, and download.")} className="hidden shrink-0 items-center gap-2 rounded-lg border border-[#e2ddd5] bg-white px-3 py-2 text-sm font-semibold sm:inline-flex"><Copy size={15} />Copy steps</button>
                    </div>
                    <ol className="mt-7">
                      {[
                        ["Open the tool in your browser", "Launch the Target KB File Resizer in Chrome, Edge or Safari—no sign-up or installation needed."],
                        ["Drop your PDF or image", "Drag a PDF, JPEG, PNG or WebP file into the file area or browse from your device."],
                        ["Enter your target size limit", "Type your Target size, for example 200, and select KB or MB."],
                        ["Compress, preview and download", "Click Compress to target size, check legibility and download the file immediately."],
                      ].map(([title, text], index) => (
                        <li className="relative ml-4 border-l-2 border-[#d9dfda] pb-7 pl-12 last:border-transparent" key={title}>
                          <span className="absolute -left-4 top-0 grid h-8 w-8 place-items-center rounded-full bg-[#e7efe9] font-mono text-xs font-semibold text-[#254b38] ring-4 ring-[#faf9f6]">{String(index + 1).padStart(2, "0")}</span>
                          <h3 className="font-semibold">{title}</h3><p className="mt-1 leading-7 text-[#57534e]">{text}</p>
                        </li>
                      ))}
                    </ol>
                  </section>
                );
              }
              if (post.slug === "ilovepdf-alternative" && section.heading === "Try Other Tools on DigiCyberCafe") {
                return (
                  <section className="scroll-mt-24 py-10" id={id} key={section.heading}>
                    <h2 className="text-3xl font-semibold tracking-tight">Try Other Tools on DigiCyberCafe</h2>
                    <div className="mt-5 flex flex-wrap gap-x-5 gap-y-3">
                      {[
                        ["Photo Enhancer", "/tools/photo-enhancer-online"],
                        ["Passport Size Photo Maker", "/tools/passport-size-photo-maker"],
                        ["Name & Date on Photo (DOP)", "/tools/photo-name-date-generator"],
                        ["Background Remover", "/tools/image-background-remover"],
                        ["ID Card Joiner", "/tools/id-card-front-back-joiner"],
                        ["Calculate Age & Eligibility", "/tools/sarkari-exam-age-calculator"],
                        ["Quotation to Invoice", "/tools/free-invoice-generator"],
                        ["Mutual Fund Calculator", "/tools/mutual-fund-sip-lumpsum-calculator"],
                      ].map(([title, href]) => <Link className="font-semibold text-[#254b38] underline decoration-[#254b38]/30 underline-offset-4 hover:decoration-[#254b38]" href={href} key={title}>{title}</Link>)}
                    </div>
                  </section>
                );
              }
              return (
                <section className="scroll-mt-24 border-b border-[#e2ddd5] py-10" id={id} key={section.heading}>
                  <h2 className="text-3xl font-semibold tracking-tight">{section.heading}</h2>
                  {section.paragraphs.map((paragraph) => <p className="mt-4 text-lg leading-8 text-[#57534e]" key={paragraph}>{paragraph}</p>)}
                  {section.bullets && <ul className="mt-5 grid gap-3">{section.bullets.map((bullet) => <li className="flex gap-3 rounded-xl border border-[#e2ddd5] bg-white p-4 leading-7" key={bullet}><CheckCircle2 size={19} className="mt-1 shrink-0 text-[#254b38]" /><span>{bullet}</span></li>)}</ul>}
                </section>
              );
            })}

            <section className="scroll-mt-24 py-10" id="faq">
              <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#254b38]">Common questions</p>
              <h2 className="mt-2 text-3xl font-semibold">Frequently asked questions</h2>
              <div className="mt-6 space-y-3">
                {post.faqs.map((faq, index) => (
                  <details ref={(element) => { if (element) faqRefs.current[index] = element; }} className="group rounded-xl border border-[#e2ddd5] bg-white" key={faq.question}>
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-semibold marker:hidden">
                      <span>{faq.question}</span>
                      <span className="shrink-0 text-2xl leading-none text-[#254b38] transition-transform group-open:rotate-45">+</span>
                    </summary>
                    <p className="border-t border-[#e2ddd5]/70 px-5 py-4 leading-7 text-[#57534e]">{faq.answer}</p>
                  </details>
                ))}
              </div>
              {post.faqs.length > 0 && <button type="button" onClick={() => faqRefs.current.forEach((item) => item.open = true)} className="mt-4 text-sm font-semibold text-[#254b38] underline underline-offset-4">Expand all FAQs</button>}
            </section>

            <section className="rounded-2xl border border-[#e2ddd5] bg-white p-6">
              <h2 className="text-xl font-semibold">Sources and references</h2>
              <ul className="mt-4 space-y-3">
                {post.sources.map((source) => <li key={source.url}><a className="text-sm font-semibold text-[#254b38] underline underline-offset-4" href={source.url} rel="noreferrer" target="_blank">{source.title}</a></li>)}
              </ul>
            </section>

            <article className="mt-10 rounded-2xl border border-[#e2ddd5] bg-[#fff] p-6">
              <BadgeCheck className="text-[#254b38]" />
              <h2 className="mt-3 text-2xl font-semibold">Ready to compress offline?</h2>
              <p className="mt-2 text-[#57534e]">No account required for standard browser compression.</p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link href="/tools/target-kb-file-resizer" className="rounded-full bg-[#254b38] px-5 py-3 text-sm font-semibold text-white hover:bg-[#20362b]">Open Target KB Resizer</Link>
                <Link href="/tools" className="rounded-full border border-[#e2ddd5] bg-[#f5f3ee] px-5 py-3 text-sm font-semibold">Explore all tools</Link>
              </div>
            </article>

            <div className="mt-10 flex flex-wrap justify-between gap-3">
              <Link href="/blog" className="inline-flex items-center gap-2 rounded-full border border-[#e2ddd5] bg-white px-5 py-3 font-semibold"><ArrowLeft size={16} />All posts</Link>
              <Link href="/blog" className="inline-flex items-center gap-2 rounded-full bg-[#254b38] px-5 py-3 font-semibold text-white">Next article<ArrowRight size={16} /></Link>
            </div>
          </article>
        </div>
      </div>
    </main>
  );
}
