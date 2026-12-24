import { Suspense } from "react";
import { LiquidLogin } from "@/components/login/liquid-login";

async function Formulario({ params }: { params: Promise<{ next?: string }> }) {
  const { next } = await params;
  return <LiquidLogin next={next} />;
}

export default function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-[radial-gradient(60%_40%_at_20%_0%,rgba(251,146,60,.16),transparent_70%),radial-gradient(50%_40%_at_90%_100%,rgba(194,65,12,.10),transparent_70%)] bg-wash p-4">
      <Suspense fallback={<LiquidLogin />}><Formulario params={searchParams} /></Suspense>
    </main>
  );
}
