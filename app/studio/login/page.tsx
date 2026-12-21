import StudioLoginForm from "@/components/studio/StudioLoginForm";

export const dynamic = "force-dynamic";

function isConfigured(value: string | undefined) {
  return Boolean(value?.trim() && !/your-|placeholder|replace-with/i.test(value));
}

export default function StudioLoginPage() {
  const authConfigured = isConfigured(process.env.NEXT_PUBLIC_SUPABASE_URL)
    && isConfigured(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
    && isConfigured(process.env.SUPABASE_SERVICE_ROLE_KEY);

  return <StudioLoginForm authConfigured={authConfigured} />;
}
