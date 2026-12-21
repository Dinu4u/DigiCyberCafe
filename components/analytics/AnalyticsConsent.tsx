"use client";

import Script from "next/script";

const gtmId = process.env.NEXT_PUBLIC_GTM_ID?.trim() || "GTM-ND3TMVQM";

if (gtmId && !/^GTM-[A-Z0-9]+$/i.test(gtmId)) {
  throw new Error("NEXT_PUBLIC_GTM_ID must be a valid GTM container ID.");
}

export function AnalyticsConsent() {
  if (!gtmId) return null;

  return (
    <Script
      id="google-tag-manager"
      strategy="afterInteractive"
      dangerouslySetInnerHTML={{
        __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w.gtag=function(){w[l].push(arguments);};w.gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',functionality_storage:'granted',security_storage:'granted'});w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!=='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtmId}');`,
      }}
    />
  );
}
