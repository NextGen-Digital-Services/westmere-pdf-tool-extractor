import { CertScanApp } from "@/components/CertScanApp";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <CertScanApp />
      <Footer />
    </div>
  );
}
