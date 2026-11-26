import { AuthProvider } from '@/components/AuthProvider';
import Sidebar from '@/components/Sidebar';
import AssistantWidget from '@/components/AssistantWidget';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthProvider>
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <Sidebar />
        <main className="lg:pl-[var(--sidebar-width,18rem)] transition-[padding] duration-200 ease-out motion-reduce:transition-none flex-1">
          <div className="px-3 py-4 sm:px-6 sm:py-6 lg:p-8 max-w-7xl mx-auto">{children}</div>
        </main>
        <AssistantWidget />
      </div>
    </AuthProvider>
  );
}
