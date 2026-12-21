import type { Metadata } from "next";
import { BackToHome } from "@/components/navigation/BackToHome";
import { AD_CONFIG } from "@/config/adPolicy";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms, permitted use, and limitations for DigiCyberCafe utilities and Photographer Studio.",
  alternates: { canonical: "/terms-of-service" },
};

export default function TermsOfServicePage() {
  return (
    <main className="mx-auto max-w-4xl px-5 py-12 sm:py-16">
      <BackToHome />
      <p className="text-sm font-medium uppercase tracking-wide text-emerald-800">Legal</p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight text-slate-900">Terms of Service</h1>
      <p className="mt-3 text-sm text-slate-500">Effective date: December 3, 2026</p>
      <div className="mt-8 space-y-7 leading-7 text-slate-600">
        <section>
          <h2 className="text-xl font-semibold text-slate-900">1. Agreement and operator</h2>
          <p className="mt-2">
            These terms apply when you use DigiCyberCafe, operated by {AD_CONFIG.PUBLISHER_INFO.NAME}
            {" "}in {AD_CONFIG.PUBLISHER_INFO.LOCATION}. If you do not agree, do not use
            the service. Contact{" "}
            <a className="underline" href={`mailto:${AD_CONFIG.PUBLISHER_INFO.EMAIL}`}>{AD_CONFIG.PUBLISHER_INFO.EMAIL}</a>
            {" "}with questions.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold text-slate-900">2. Intended use and your content</h2>
          <p className="mt-2">
            Use tools only for lawful purposes and only with files and material
            you have the right to use. You are responsible for the accuracy,
            legality, backup, review, and final submission of content you enter,
            generate, download, or share. Do not attempt to disrupt, reverse
            engineer, abuse, or gain unauthorized access to the service or its
            providers. You are responsible for obtaining permission to use
            materials and complying with applicable copyright, privacy, and
            platform rules.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold text-slate-900">3. Tools are aids, not official advice</h2>
          <p className="mt-2">
            Calculations, formatting, image dimensions, compression, conversions,
            document templates, and generated output are provided as general
            utilities. Results can depend on your browser, input, settings, and
            the destination service. No photo, application, exam eligibility,
            financial estimate, tax document, or converted file is guaranteed to
            be accepted or accurate for a particular purpose. Check official
            instructions and review every result before relying on it. DigiCyberCafe
            is not affiliated with government agencies, exam authorities, or
            financial institutions.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold text-slate-900">4. Availability and third parties</h2>
          <p className="mt-2">
            Features are provided on an as-available basis and may change,
            temporarily fail, or be withdrawn. Some features depend on browser
            capabilities or third-party providers. Links and integrations with
            third parties are governed by their own terms and privacy notices.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold text-slate-900">5. Disclaimer and liability</h2>
          <p className="mt-2">
            To the extent permitted by applicable law, the service is provided
            without warranties, express or implied, including warranties of
            availability, fitness for a particular purpose, or error-free
            operation. To the extent permitted by law, DigiCyberCafe and its operator
            are not liable for indirect, incidental, special, consequential, or
            punitive loss, or for loss of data, business, opportunity, or
            submissions resulting from use of the service. Nothing in these terms
            excludes liability that cannot lawfully be excluded, or limits
            consumer rights that cannot be waived.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold text-slate-900">6. Changes and governing law</h2>
          <p className="mt-2">
            We may revise these terms as the service changes. The revised terms
            apply from publication. Applicable law and competent courts will be
            determined under mandatory rules; nothing here removes consumer
            protections that apply to you.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold text-slate-900">7. Photographer Studio plans and fees</h2>
          <p className="mt-2">
            Studio plans and add-ons are digital services. Before confirming payment, checkout
            displays the base price, applicable platform handling fee, and total. Platform
            fees range from ₹3 to ₹75 and are non-refundable except where applicable law or a
            confirmed payment-processing error requires otherwise. See our{" "}
            <a className="underline" href="/refund-policy">Refund &amp; Cancellation Policy</a>
            {" "}for payment issue and refund details.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold text-slate-900">8. Client selection links and expiry</h2>
          <p className="mt-2">
            An activated client selection link is available for 45 days. If eligible, the
            studio may reactivate an expired link for one additional 7-day period while its
            thumbnails remain available. Client links are intended for the named couple;
            anyone who receives a link may be able to access and vote in that project.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold text-slate-900">9. Thumbnail storage and deletion</h2>
          <p className="mt-2">
            Compressed project thumbnails are stored in Cloudflare R2 and are scheduled for
            automatic deletion after 60 days. Original photographs remain with the
            photographer and are not uploaded by the browser downscaler. Selection records
            may remain in the project manifest after thumbnail files are removed, but the
            underlying images cannot be recovered from DigiCyberCafe after deletion.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold text-slate-900">10. Active project lifecycle and credits</h2>
          <p className="mt-2">
            Activating a project locks its names and uploaded photo manifest and consumes
            one project credit. Active projects cannot be renamed or supplemented with
            additional thumbnails. Deleting an active project disables its client link and
            removes its thumbnails; the consumed credit is not restored. These lifecycle
            rules help prevent reuse of a project credit for a different event.
          </p>
        </section>
      </div>
    </main>
  );
}
