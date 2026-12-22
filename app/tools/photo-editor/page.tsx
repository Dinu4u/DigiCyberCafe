import type { Metadata } from "next";
import { PhotoEditor } from "@/components/tools/PhotoEditor";
import { ServerJsonLd } from "@/components/seo/ServerJsonLd";

export const metadata: Metadata = {
  title: "Free Online Photo Editor — No Upload",
  description: "Edit, crop, color-grade, annotate, enhance and denoise photos privately in your browser.",
  alternates: { canonical: "/tools/photo-editor" },
};

const faqs = [
  ["Is the Photo Editor free?", "Yes. The browser tool is free to use and does not require an account."],
  ["Are photos uploaded?", "Standard Photo Editor processing is designed to run locally in the browser. It does not upload files for editing."],
  ["Which image formats are supported?", "JPEG, PNG, WebP, AVIF, GIF and SVG inputs can be selected depending on browser format support."],
  ["Can I edit high-resolution photos?", "Yes. A scaled preview is used for responsiveness and export uses the original-resolution image."],
  ["Can I export transparent images as JPEG?", "Transparent areas turn white when exporting a JPEG."],
  ["How do I meet a strict portal size?", "Use the target-KB resizer link in Export when the receiving portal requires a specific KB limit."],
];

export default function PhotoEditorPage() {
  return (
    <div>
      <PhotoEditor />
      <main className="mx-auto max-w-5xl px-5 pb-16">
        <section className="mt-8 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-2xl font-semibold text-slate-900">Photo Editor FAQs</h2>
          <div className="mt-5 space-y-3">
            {faqs.map(([question, answer]) => (
              <details className="rounded-lg border border-slate-200 p-4" key={question}>
                <summary className="cursor-pointer font-semibold text-slate-900">{question}</summary>
                <p className="mt-3 leading-7 text-slate-600">{answer}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <ServerJsonLd data={{
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map(([question, answer]) => ({
          "@type": "Question",
          name: question,
          acceptedAnswer: { "@type": "Answer", text: answer },
        })),
      }} />
    </div>
  );
}
