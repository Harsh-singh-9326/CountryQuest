'use client';

import {
  Bot,
  Calendar,
  Compass,
  History,
  LogOut,
  Menu,
  Settings,
  Smile,
  Swords,
  Trophy,
  User,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '../providers/AuthProvider';
import { useSocket } from '../providers/SocketProvider';

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const { connectionStatus } = useSocket();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { href: '/dashboard', label: 'Dashboard', icon: Compass },
    { href: '/play', label: 'Play Online', icon: Swords },
    { href: '/play-ai', label: 'Play AI', icon: Bot },
    { href: '/daily', label: 'Daily', icon: Calendar },
    { href: '/emotes', label: 'Emotes', icon: Smile },
    { href: '/leaderboard', label: 'Leaderboard', icon: Trophy },
    { href: '/history', label: 'History', icon: History },
  ];

  const handleLogout = async () => {
    await logout();
    router.push('/');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#25334F] bg-[#0B111E]/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href={user ? '/dashboard' : '/'} className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
              <Compass className="h-4 w-4" />
            </div>
            <span className="text-base font-semibold tracking-tight text-white">
              Country Clash
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const active =
                pathname === item.href ||
                (item.href !== '/' && pathname.startsWith(item.href));
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#182238] text-white border border-[#25334F]'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-[#11192B]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="hidden md:flex items-center gap-3">
          {user ? (
            <>
              <div
                className="flex items-center gap-1.5 rounded-full border border-[#25334F] bg-[#11192B] px-2.5 py-1 text-xs"
                title={`Real-time server: ${connectionStatus}`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    connectionStatus === 'connected'
                      ? 'bg-emerald-400'
                      : connectionStatus === 'reconnecting' || connectionStatus === 'connecting'
                      ? 'bg-amber-400 animate-pulse'
                      : 'bg-rose-400'
                  }`}
                />
                <span className="text-slate-300 font-mono">{user.rating} Elo</span>
              </div>

              <Link
                href="/profile"
                className="flex items-center gap-2 rounded-md border border-[#25334F] bg-[#11192B] px-2.5 py-1 text-sm text-slate-200 hover:bg-[#182238]"
              >
                <img
                  src={user.avatarUrl}
                  alt={user.username}
                  className="h-5 w-5 rounded"
                />
                {user.flagUrl && (
                  <img
                    src={user.flagUrl}
                    alt={user.countryName ?? 'Flag'}
                    title={user.countryName}
                    className="h-3.5 w-5 rounded-sm object-cover"
                  />
                )}
                <span className="font-medium">{user.username}</span>
              </Link>

              <Link
                href="/settings"
                className="rounded-md p-1.5 text-slate-400 hover:bg-[#182238] hover:text-white"
                aria-label="Settings"
              >
                <Settings className="h-4 w-4" />
              </Link>

              <button
                onClick={handleLogout}
                className="rounded-md p-1.5 text-slate-400 hover:bg-[#182238] hover:text-rose-400"
                aria-label="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/auth/login"
                className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-300 hover:text-white"
              >
                Sign in
              </Link>
              <Link
                href="/auth/register"
                className="rounded-md bg-blue-600 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-blue-500 transition-colors"
              >
                Create Account
              </Link>
            </div>
          )}
        </div>

        <button
          onClick={() => setMobileOpen((o) => !o)}
          className="md:hidden rounded-md p-2 text-slate-300 hover:bg-[#182238]"
          aria-label="Toggle navigation"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-[#25334F] bg-[#11192B] px-4 py-3 space-y-1">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className="block rounded-md px-3 py-2 text-sm font-medium text-slate-200 hover:bg-[#182238]"
            >
              {item.label}
            </Link>
          ))}
          {user ? (
            <>
              <Link
                href="/profile"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-slate-200 hover:bg-[#182238]"
              >
                <User className="h-4 w-4" />
                {user.flagUrl && (
                  <img
                    src={user.flagUrl}
                    alt={user.countryName ?? 'Flag'}
                    className="h-3.5 w-5 rounded-sm object-cover"
                  />
                )}
                {user.username} ({user.rating} Elo)
              </Link>
              <Link
                href="/settings"
                onClick={() => setMobileOpen(false)}
                className="block rounded-md px-3 py-2 text-sm text-slate-200 hover:bg-[#182238]"
              >
                Settings & Friends
              </Link>
              <button
                onClick={() => {
                  setMobileOpen(false);
                  void handleLogout();
                }}
                className="w-full text-left rounded-md px-3 py-2 text-sm text-rose-400 hover:bg-[#182238]"
              >
                Sign out
              </button>
            </>
          ) : (
            <div className="pt-2 flex gap-2">
              <Link
                href="/auth/login"
                onClick={() => setMobileOpen(false)}
                className="flex-1 text-center rounded-md border border-[#25334F] py-2 text-sm text-slate-200"
              >
                Sign in
              </Link>
              <Link
                href="/auth/register"
                onClick={() => setMobileOpen(false)}
                className="flex-1 text-center rounded-md bg-blue-600 py-2 text-sm font-medium text-white"
              >
                Register
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
