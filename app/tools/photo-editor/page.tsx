import type { Metadata } from "next";
import Link from "next/link";
import { PhotoEditor } from "@/components/tools/PhotoEditor";
import { ServerJsonLd } from "@/components/seo/ServerJsonLd";

export const metadata: Metadata = {
  title: "Free Online Photo Editor (No Upload) | DigiCyberCafe",
  description: "Edit, crop, retouch, fix blurry photos, denoise, and add signatures in your browser with zero uploads. Free, no watermark, no sign-up — DigiCyberCafe.",
  keywords: ["free online photo editor no upload", "browser photo editor", "fix blurry photo online free", "remove noise from photo", "signature multiply blend mode", "photoshop alternative browser India", "passport photo editor"],
  alternates: { canonical: "https://www.digicybercafe.online/tools/photo-editor" },
  openGraph: {
    title: "Free Online Photo Editor (No Upload) | DigiCyberCafe",
    description: "Edit, crop, retouch, fix blurry photos, denoise, and add signatures in your browser with zero uploads. Free, no watermark, no sign-up — DigiCyberCafe.",
    url: "https://www.digicybercafe.online/tools/photo-editor",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Free Online Photo Editor (No Upload) | DigiCyberCafe",
    description: "Edit, crop, retouch, fix blurry photos, denoise, and add signatures in your browser with zero uploads.",
  },
};

const faqs = [
  ["Is this Photo Editor really free, and does it add a watermark?", "Yes. DigiCyberCafe Photo Editor is free to use in the browser, with no sign-up and no DigiCyberCafe watermark on exported images."],
  ["Does DigiCyberCafe upload my photos to a server?", "No. Standard Photo Editor processing runs locally in your browser. The selected photo is not uploaded to DigiCyberCafe for editing."],
  ["Can it fix blurry, dark or noisy photos?", "Yes. Fix Photo includes portrait enhancement, Restore / Fix Blur, dehaze, highlight and shadow recovery, Remove Noise and Unsharp Mask controls."],
  ["Can I add a handwritten signature and keep the paper background transparent?", "Yes. Add a signature image layer and choose Multiply blend mode. Near-white paper areas can blend away for supported signature/stamp images."],
  ["Is there a free-use limit or sign-up requirement?", "The standard browser editor is free to use and does not require sign-up. Very large files may be limited by the browser device's available memory."],
  ["Which formats can I open and export?", "Supported input formats include JPEG, PNG, WebP, AVIF, GIF and SVG where the browser supports decoding. Export formats include PNG, JPEG and WebP, plus AVIF in browsers that support encoding."],
  ["Does the editor work on Windows, Mac, Android and iPhone?", "Yes. The editor is designed for modern desktop and mobile browsers on Windows, Mac, Android and iPhone. Feature support may vary by browser and device."],
  ["Can I shrink an exported photo to 20, 50 or 200 KB?", "Yes. Export the photo and use the Target KB File Resizer for a strict 20, 50, 100 or 200 KB portal limit, then verify the resulting file."],
] as const;

const howToSteps = [
  ["Open Photo Editor and choose a photo", "Drop a photo onto the page, click to choose a file, or paste a screenshot with Ctrl + V."],
  ["Edit or restore the photo", "Use Crop, Adjustments, Fix Photo, Filters, Retouch tools or image layers; every step can be undone with Ctrl + Z."],
  ["Export and download", "Click Export, pick PNG, JPEG or WebP and quality, then download the full-resolution image immediately."],
] as const;

export default function PhotoEditorPage() {
  return (
    <div>
      <PhotoEditor />
      <main className="mx-auto max-w-5xl px-4 py-12">
        <section>
          <span className="inline-flex rounded-full border border-emerald-100 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">Image tools · Free · No upload · No sign-up</span>
          <h1 className="mt-5 text-4xl font-semibold tracking-tight text-slate-950">How to edit a photo online for free, with no upload</h1>
          <p className="mt-5 max-w-4xl text-lg leading-8 text-slate-600">
            DigiCyberCafe&apos;s <strong>Photo Editor</strong> edits and restores photos directly in your browser: crop with 8-handle precision, straighten and fix perspective, adjust light and color with highlight protection, rescue blurry or noisy photos using <strong>Fix Photo</strong>, add text, shapes, drawings, and image layers (including signatures with <strong>Multiply</strong> blend mode), then export full-resolution PNG, JPEG, or WebP. It is free, needs no sign-up, and your photos stay on your device.
          </p>
        </section>

        <section className="mt-12">
          <h2 className="text-2xl font-semibold text-slate-950">What it does</h2>
          <ul className="mt-5 space-y-4 text-slate-600">
            <li><strong className="text-slate-900">Crop &amp; Transform:</strong> 8-handle drag crop (4 corners + 4 sides) with aspect presets (<code>Free</code>, <code>Original</code>, <code>1:1</code>, <code>4:3</code>, <code>3:2</code>, <code>16:9</code>, <code>4:5</code>, <code>9:16</code>), rotate 90°, flip horizontal/vertical, fine straighten, and vertical/horizontal perspective correction.</li>
            <li><strong className="text-slate-900">Light, Color &amp; Tone:</strong> Exposure, highlight-safe brightness (prevents white burn on faces), contrast, highlights recovery, shadows lift, saturation, vibrance, temperature, tint, sharpness, vignette, and grain.</li>
            <li><strong className="text-slate-900">Fix Photo Restoration Suite:</strong> One-click <strong>Auto Enhance Portrait</strong>, <strong>Restore / Fix Blur</strong>, and <strong>Crisp Scanned Document</strong> presets; live <strong>Histogram + Auto Levels</strong>; 3-slider <strong>Unsharp Mask</strong> (<code>Amount</code>, <code>Radius</code>, <code>Threshold</code>); <strong>Dehaze</strong> for faded/milky scans; <strong>Auto White Balance Eyedropper</strong>; <strong>Remove Noise</strong> (edge-preserving Web Worker denoise) &amp; <strong>Add Noise</strong>; and selective <strong>HSL Skin/Color Balance</strong>.</li>
            <li><strong className="text-slate-900">Retouch, Markup &amp; Layers:</strong> Non-destructive <strong>Spot Healing Brush (<code>J</code>)</strong>, <strong>Clone Stamp (<code>S</code>)</strong>, freehand <strong>Brush (<code>B</code>)</strong>, <strong>Eraser (<code>E</code>)</strong>, Text, Rectangle, Ellipse, Arrow, Line, and <strong>Add Image Layer</strong> with <strong>Opacity</strong> and Photoshop-style <strong>Blend Modes</strong> (<code>Normal</code>, <code>Multiply</code> for white-paper signatures/stamps, <code>Screen</code>, <code>Overlay</code>).</li>
            <li><strong className="text-slate-900">Frames &amp; Borders:</strong> Clean solid borders or <strong>Polaroid</strong> frames with optional bottom caption text, customizable color, font, and corner radius.</li>
          </ul>
        </section>

        <section className="mt-12 grid gap-5 md:grid-cols-2">
          <article className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-xl font-semibold text-slate-950">Export</h2>
            <p className="mt-3 leading-7 text-slate-600">Export PNG, JPEG, or WebP at full original resolution, plus AVIF in browsers that support encoding it. Transparent areas turn white when exporting as JPEG. For strict portal limits, use the <Link className="font-medium text-emerald-800 underline underline-offset-4" href="/tools/target-kb-file-resizer">Target KB File Resizer</Link>.</p>
          </article>
          <article className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-xl font-semibold text-slate-950">Privacy &amp; Performance</h2>
            <p className="mt-3 leading-7 text-slate-600">Editing runs locally with HTML5 Canvas and Web Workers for heavy Remove Noise and Unsharp Mask tasks. A lightweight scaled preview keeps sliders responsive, while Export applies the result at full resolution.</p>
          </article>
        </section>

        <section className="mt-12">
          <h2 className="text-2xl font-semibold text-slate-950">How to use Photo Editor in 3 steps</h2>
          <ol className="mt-5 space-y-3">
            {howToSteps.map(([title, text], index) => (
              <li className="rounded-xl border border-slate-200 bg-white p-5" key={title}><span className="font-mono text-xs font-semibold text-emerald-800">{String(index + 1).padStart(2, "0")}</span><strong className="ml-3 text-slate-900">{title}</strong><p className="mt-2 text-slate-600">{text}</p></li>
            ))}
          </ol>
        </section>

        <section className="mt-12">
          <p className="text-sm leading-7 text-slate-600">photo editor · crop · fix blurry photo · remove noise · white balance · clone stamp · spot healing · add signature · layers</p>
          <ul className="mt-5 grid gap-3 sm:grid-cols-3">
            <li className="rounded-lg bg-emerald-50 p-4 text-sm text-slate-700">✓ Free with no sign-up/daily limit/watermark</li>
            <li className="rounded-lg bg-emerald-50 p-4 text-sm text-slate-700">✓ Files stay in your browser; nothing uploaded</li>
            <li className="rounded-lg bg-emerald-50 p-4 text-sm text-slate-700">✓ Windows, Mac, Android &amp; iPhone modern browsers</li>
          </ul>
        </section>

        <section className="mt-12">
          <h2 className="text-2xl font-semibold text-slate-950">DigiCyberCafe Photo Editor vs. iLoveIMG</h2>
          <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-slate-50"><tr><th className="p-4">Comparison</th><th className="p-4">DigiCyberCafe Photo Editor</th><th className="p-4">iLoveIMG</th></tr></thead>
              <tbody className="divide-y divide-slate-200 [&_td]:p-4 [&_th]:p-4">
                <tr><th>Your files</th><td>Processed locally in browser</td><td>Server-based workflow</td></tr>
                <tr><th>Free use</th><td>Free browser tool; no sign-up</td><td>Free tier with plan limits</td></tr>
                <tr><th>Blur, noise &amp; portrait recovery</th><td>Fix Photo, Unsharp, Denoise and portrait controls</td><td>General image tools; feature support varies</td></tr>
                <tr><th>Signature &amp; stamp overlays</th><td>Image layers with Multiply, Screen and Overlay blends</td><td>General image editing; compare current feature set</td></tr>
                <tr><th>Speed</th><td>Local processing; no upload wait</td><td>Upload/download network workflow</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-12">
          <h2 className="text-2xl font-semibold text-slate-950">Frequently asked questions</h2>
          <div className="mt-5 space-y-3">
            {faqs.map(([question, answer]) => <details className="rounded-lg border border-slate-200 bg-white p-5" key={question}><summary className="cursor-pointer font-semibold text-slate-900">{question}</summary><p className="mt-3 leading-7 text-slate-600">{answer}</p></details>)}
          </div>
        </section>

        <section className="mt-12">
          <h2 className="text-2xl font-semibold text-slate-950">Related tools</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Link className="rounded-lg border border-slate-200 p-4 font-medium text-emerald-800 hover:border-emerald-700" href="/tools/target-kb-file-resizer">Target KB File Resizer</Link>
            <Link className="rounded-lg border border-slate-200 p-4 font-medium text-emerald-800 hover:border-emerald-700" href="/tools/passport-photo-maker">Passport Size Photo Maker</Link>
            <Link className="rounded-lg border border-slate-200 p-4 font-medium text-emerald-800 hover:border-emerald-700" href="/tools/photo-name-date-generator">Name &amp; Date on Photo (DOP)</Link>
            <Link className="rounded-lg border border-slate-200 p-4 font-medium text-emerald-800 hover:border-emerald-700" href="/tools/id-card-front-back-joiner">ID Card Joiner</Link>
            <Link className="rounded-lg border border-slate-200 p-4 font-medium text-emerald-800 hover:border-emerald-700" href="/tools/image-background-remover">Background Remover</Link>
            <Link className="rounded-lg border border-slate-200 p-4 font-medium text-emerald-800 hover:border-emerald-700" href="/tools/photo-enhancer-online">Photo Enhancer</Link>
          </div>
        </section>
      </main>
      <ServerJsonLd data={{
        "@context":"https://schema.org","@type":"WebApplication","name":"DigiCyberCafe Photo Editor","url":"https://www.digicybercafe.online/tools/photo-editor","applicationCategory":"MultimediaApplication","operatingSystem":"Any (Modern Web Browser)",
        offers:{ "@type":"Offer","price":"0","priceCurrency":"INR" },
        featureList:["Crop & Transform (8-handle crop, perspective)","Light & Color Adjustments (highlight-safe brightness)","Fix Photo Suite (Auto Enhance Portrait, Unsharp Mask, Dehaze, Auto Levels & Histogram, Remove/Add Noise via Web Worker, Auto White Balance Eyedropper, HSL Skin Balance)","Non-destructive Spot Healing & Clone Stamp","Image Layers with Multiply Blend Mode","Polaroid Caption Frames"],
      }} />
      <ServerJsonLd data={{
        "@context":"https://schema.org","@type":"HowTo","name":"How to use DigiCyberCafe Photo Editor","step":howToSteps.map(([name,text],index)=>({"@type":"HowToStep","position":index+1,"name":name,"text":text}))
      }} />
      <ServerJsonLd data={{
        "@context":"https://schema.org","@type":"FAQPage",mainEntity:faqs.map(([question,answer])=>({"@type":"Question","name":question,"acceptedAnswer":{"@type":"Answer","text":answer}}))
      }} />
    </div>
  );
}
