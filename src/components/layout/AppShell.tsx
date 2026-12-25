import React from 'react';
import type { ActiveRoute } from '../../types';
import { Sidebar } from './Sidebar';

export interface AppShellProps {
  activeRoute: ActiveRoute;
  onNavigate: (route: ActiveRoute) => void;
  floatingHudOpen: boolean;
  onToggleFloatingHud: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeRoute,
  onNavigate,
  floatingHudOpen,
  onToggleFloatingHud,
  children,
}) => {
  return (
    <div className="h-screen w-screen flex bg-[#F7F9F7] text-[#14241E] overflow-hidden">
      <Sidebar
        activeRoute={activeRoute}
        onNavigate={onNavigate}
        floatingHudOpen={floatingHudOpen}
        onToggleFloatingHud={onToggleFloatingHud}
      />
      <main className="flex-1 min-w-0 h-full overflow-y-auto">
        <div className="max-w-[1240px] mx-auto px-7 py-6 pb-28">{children}</div>
      </main>
    </div>
  );
};
