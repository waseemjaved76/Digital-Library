import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { PageRoute, UserProfile } from '../types';

interface NavbarProps {
  siteName: string;
  currentRoute: PageRoute;
  onNavigate: (route: PageRoute) => void;
  user: UserProfile | null;
}

export function Navbar({ siteName, currentRoute, onNavigate, user }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: Array<{ route: PageRoute; label: string }> = [
    { route: 'home', label: 'Home' },
    { route: 'catalogue', label: 'All Books' },
    { route: 'categories', label: 'Categories' },
    { route: 'subscription', label: 'Subscription' },
    { route: 'contact', label: 'Contact Us' },
  ];

  const handleNav = (route: PageRoute) => {
    setMobileOpen(false);
    onNavigate(route);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#FAF9F6]/95 backdrop-blur-sm border-b border-[#E5E2DC]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="font-display text-xl font-semibold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0F5132]"
        >
          {siteName}
        </button>

        {/* Zone 2: 5 concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#57534E]">
          {navItems.map((item) => {
            const active =
              currentRoute === item.route ||
              (item.route === 'catalogue' && currentRoute === 'book-details');
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleNav(item.route)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'text-[#1C1917] border-[#0F5132]'
                    : 'border-transparent hover:text-[#1C1917] hover:border-[#D6D3CD]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action button */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleNav(user ? 'dashboard' : 'auth')}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-medium rounded-md bg-[#0F5132] text-white hover:bg-[#0B3D26] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {user ? 'My Account' : 'Login / Register'}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-md border border-[#E5E2DC] text-[#1C1917] bg-white cursor-pointer"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#E5E2DC] bg-white px-4 py-4 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.route}
              type="button"
              onClick={() => handleNav(item.route)}
              className={`block w-full text-left px-3 py-2.5 text-sm font-medium rounded-md ${
                currentRoute === item.route
                  ? 'bg-[#F3F1EC] text-[#1C1917]'
                  : 'text-[#57534E] hover:bg-[#FAF9F6] hover:text-[#1C1917]'
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="pt-2 border-t border-[#E5E2DC]">
            <button
              type="button"
              onClick={() => handleNav(user ? 'dashboard' : 'auth')}
              className="w-full px-4 py-2.5 text-sm font-medium rounded-md bg-[#0F5132] text-white"
            >
              {user ? 'My Account' : 'Login / Register'}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
