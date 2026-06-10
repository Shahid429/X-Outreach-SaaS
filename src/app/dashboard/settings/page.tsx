import { Sidebar } from "../../../components/layout/sidebar";
import { TopNav } from "../../../components/layout/top-nav";
import { SectionHeader } from "../../../components/dashboard/section-header";

export default function SettingsPage() {
  return (
    <div className="flex min-h-screen bg-black">
      <Sidebar />
      
      <main className="ml-64 flex-1 flex flex-col">
        <TopNav />
        
        <div className="mt-20 flex-1 overflow-auto">
          <div className="p-8">
            <SectionHeader
              title="Settings"
              description="Manage your account and preferences"
            />
            
            <div className="mt-8 rounded-lg border border-white/10 bg-white/5 p-8 text-center">
              <p className="text-gray-400">Settings page coming soon</p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
