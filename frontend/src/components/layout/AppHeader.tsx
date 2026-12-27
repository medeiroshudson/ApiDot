'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Menu, Settings, Sliders, ChevronDown, LogOut, Globe, Check, MonitorUp } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { APP_VERSION, formatDisplayVersion } from '@/lib/version';
import { useAuthStore } from '@/stores/useAuthStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { useRequestStore } from '@/stores/useRequestStore';
import { useUpdateStore } from '@/stores/useUpdateStore';
import { isDesktop } from '@/lib/desktop/runtime';
import { useAppRoute } from '@/hooks/useAppRoute';
import { toDeepLink } from '@/lib/routing/route';
import { useTranslation } from '@/hooks/useTranslation';
import ApiDotLogo from '@assets/api-dot-white.svg';

export interface AppHeaderProps {
  title?: string;
  isAgentOnline?: boolean;
  isDrawerOpen?: boolean;
  onToggleDrawer?: () => void;
  environments?: string[];
  activeEnvironment?: string | null;
  onSelectEnvironment?: (env: string | null) => void;
  onOpenEnvironmentSettings?: () => void;
  onOpenSettings?: () => void;
  activeWorkspaceId?: string | null;
}

export function getUserInitials(displayName?: string, email?: string): string {
  if (displayName && displayName.trim()) {
    const parts = displayName.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return parts[0].slice(0, 2).toUpperCase();
  }
  if (email && email.trim()) {
    return email.trim().slice(0, 2).toUpperCase();
  }
  return 'U';
}

export function getRoleBadgeClasses(roleName?: string | null): string {
  switch (roleName?.toLowerCase()) {
    case 'owner':
      return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
    case 'admin':
      return 'bg-purple-500/10 text-purple-400 border-purple-500/20';
    case 'member':
    default:
      return 'bg-blue-500/10 text-blue-400 border-blue-500/20';
  }
}

export function AppHeader({
  title = 'ApiDot',
  isAgentOnline = false,
  isDrawerOpen = false,
  onToggleDrawer,
  environments = [],
  activeEnvironment = null,
  onSelectEnvironment,
  onOpenEnvironmentSettings,
  onOpenSettings,
  activeWorkspaceId = null,
}: AppHeaderProps) {
  const router = useRouter();
  const { t, locale, setLocale } = useTranslation();
  const { user, isAuthenticated, isLoading, logout } = useAuthStore();
  const storeActiveWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const currentWorkspaceId = activeWorkspaceId ?? storeActiveWorkspaceId;

  const updateStatus = useUpdateStore((s) => s.status);
  const availableVersion = useUpdateStore((s) => s.availableVersion);
  const isDesktopEnv = isDesktop();
  const showUpdatePill = isDesktopEnv && updateStatus === 'available';
  const { route } = useAppRoute();

  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const [isEnvMenuOpen, setIsEnvMenuOpen] = useState(false);
  const envMenuRef = useRef<HTMLDivElement>(null);

  const activeMembership = user?.workspaces?.find((w) => w.id === currentWorkspaceId);
  const role =
    activeMembership?.role ??
    (user?.workspaces?.length === 1 ? user.workspaces[0].role : user?.isRoot ? 'Owner' : null);

  const initials = getUserInitials(user?.displayName, user?.email);

  // Close user menu and environment menu on click outside and on Escape key
  useEffect(() => {
    if (!isUserMenuOpen && !isEnvMenuOpen) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
      if (envMenuRef.current && !envMenuRef.current.contains(e.target as Node)) {
        setIsEnvMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsUserMenuOpen(false);
        setIsEnvMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isUserMenuOpen, isEnvMenuOpen]);

  const handleLogout = async () => {
    setIsUserMenuOpen(false);
    try {
      await logout();
    } catch {
      // fallback
    } finally {
      useWorkspaceStore.getState().reset();
      useRequestStore.getState().reset();
      router.replace('/login');
    }
  };

  return (
    <header className="h-14 border-b border-neutral-800 bg-neutral-950 px-4 flex items-center justify-between select-none">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggleDrawer}
          aria-label="Alternar menu de navegação"
          aria-expanded={isDrawerOpen}
          aria-controls="collections-drawer"
          className="md:hidden p-2 rounded-md text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors focus:outline-hidden focus:ring-2 focus:ring-neutral-400 cursor-pointer"
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
        </button>
        <div className="flex items-center gap-2">
          {title === 'ApiDot' ? (
            <div className="flex items-center gap-2">
              <ApiDotLogo className="h-6 w-auto shrink-0 text-white" aria-label="ApiDot" />
              <span className="sr-only">ApiDot</span>
            </div>
          ) : (
            <span className="font-bold text-base tracking-tight text-white">{title}</span>
          )}
          <span className="hidden sm:inline-block text-xs px-2 py-0.5 rounded-sm bg-neutral-800 text-neutral-400">
            {formatDisplayVersion(APP_VERSION)}
          </span>
          {showUpdatePill && (
            <button
              type="button"
              onClick={() => onOpenSettings?.()}
              aria-label={t('updater.updateAvailableAria')}
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-400 hover:bg-blue-500/20 text-xs transition-colors cursor-pointer"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" aria-hidden="true" />
              <span>{t('updater.updatePill', { version: formatDisplayVersion(availableVersion || '') })}</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        {/* Environment Pill */}
        <div className="relative" ref={envMenuRef}>
          <button
            type="button"
            onClick={() => {
              setIsEnvMenuOpen((prev) => !prev);
              setIsUserMenuOpen(false);
            }}
            aria-haspopup="menu"
            aria-expanded={isEnvMenuOpen}
            aria-label={t('header.environmentSelectorAria')}
            className="flex items-center gap-1.5 h-8 px-2.5 rounded-md bg-neutral-900 border border-neutral-800 hover:border-neutral-700 text-neutral-200 text-xs transition-colors focus:outline-hidden focus:ring-1 focus:ring-neutral-400 max-w-[120px] sm:max-w-[180px] cursor-pointer"
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                activeEnvironment
                  ? 'bg-emerald-400 shadow-xs shadow-emerald-500/50'
                  : 'bg-neutral-600'
              }`}
            />
            <span className="truncate font-medium">
              {activeEnvironment || t('header.noEnvironment')}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-neutral-400 shrink-0 transition-transform duration-150 ${
                isEnvMenuOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {isEnvMenuOpen && (
            <div
              role="menu"
              aria-label={t('header.environments')}
              data-testid="environment-dropdown-menu"
              className="absolute right-0 top-full mt-1.5 w-60 bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl py-1.5 z-50 flex flex-col"
            >
              <div className="max-h-60 overflow-y-auto py-0.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsEnvMenuOpen(false);
                    onSelectEnvironment?.(null);
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 sm:py-1.5 text-xs text-neutral-300 hover:text-white hover:bg-neutral-800 transition-colors text-left cursor-pointer"
                >
                  <span className="truncate">{t('header.noEnvironment')}</span>
                  {!activeEnvironment && (
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                  )}
                </button>

                {(environments ?? []).map((env, idx) => {
                  const isSelected = activeEnvironment === env;
                  return (
                    <button
                      key={`${env}-${idx}`}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsEnvMenuOpen(false);
                        onSelectEnvironment?.(env);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 sm:py-1.5 text-xs text-neutral-300 hover:text-white hover:bg-neutral-800 transition-colors text-left cursor-pointer"
                    >
                      <span className="truncate">{env}</span>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="my-1 border-t border-neutral-800" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsEnvMenuOpen(false);
                  onOpenEnvironmentSettings?.();
                }}
                className="w-full flex items-center gap-2 px-3 py-2 sm:py-1.5 text-xs text-neutral-300 hover:text-white hover:bg-neutral-800 transition-colors text-left cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5 text-neutral-400 shrink-0" aria-hidden="true" />
                <span className="truncate">{t('header.environmentManage')}</span>
              </button>
            </div>
          )}
        </div>

        {/* Web affordance: hand the current route over to the desktop app. */}
        {!isDesktopEnv && (route.kind === 'workspace' || route.kind === 'request') && (
          <a
            href={toDeepLink(route)}
            aria-label={t('header.openInDesktop')}
            title={t('header.openInDesktop')}
            data-testid="open-in-desktop"
            className="p-2 rounded-md text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors focus:outline-hidden focus:ring-2 focus:ring-neutral-400 cursor-pointer"
          >
            <MonitorUp className="w-4 h-4" aria-hidden="true" />
          </a>
        )}

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label={t('header.globalSettings')}
          aria-haspopup="dialog"
          title={t('header.globalSettings')}
          className="hidden sm:flex p-2 rounded-md text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors focus:outline-hidden focus:ring-2 focus:ring-neutral-400 cursor-pointer"
        >
          <Settings className="w-4 h-4" aria-hidden="true" />
        </button>

        {/* User Profile Menu */}
        {isAuthenticated && user && !isLoading && (
          <div className="relative" ref={userMenuRef}>
            <button
              type="button"
              onClick={() => {
                setIsUserMenuOpen((prev) => !prev);
                setIsEnvMenuOpen(false);
              }}
              aria-label={`Menu do usuário: ${user.displayName || user.email}`}
              aria-expanded={isUserMenuOpen}
              aria-haspopup="menu"
              className="flex items-center gap-2 p-1 pl-1.5 pr-2 rounded-full hover:bg-neutral-800 transition-colors focus:outline-hidden focus:ring-2 focus:ring-neutral-400 cursor-pointer"
            >
              <div
                data-testid="user-avatar"
                className="w-7 h-7 rounded-full bg-blue-600 text-white font-semibold text-xs flex items-center justify-center shrink-0 shadow-xs"
              >
                {initials}
              </div>

              <div className="hidden md:flex flex-col text-left leading-tight max-w-[130px]">
                <span className="text-xs font-medium text-neutral-200 truncate">
                  {user.displayName || user.email}
                </span>
                <span className="text-[10px] text-neutral-400 truncate">
                  {user.email}
                </span>
              </div>

              <ChevronDown
                className={`w-3.5 h-3.5 text-neutral-400 transition-transform duration-150 ${
                  isUserMenuOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {/* Dropdown Menu */}
            {isUserMenuOpen && (
              <div
                role="menu"
                aria-label="Opções do usuário"
                data-testid="user-dropdown-menu"
                className="absolute right-0 top-full mt-1.5 w-64 bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl py-2 z-50 flex flex-col"
              >
                {/* User info header */}
                <div className="px-3.5 py-2 border-b border-neutral-800 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-blue-600 text-white font-semibold text-sm flex items-center justify-center shrink-0">
                    {initials}
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-semibold text-neutral-100 truncate">
                      {user.displayName || user.email}
                    </span>
                    <span className="text-[11px] text-neutral-400 truncate">
                      {user.email}
                    </span>
                  </div>
                </div>

                {/* Language Switcher */}
                <div className="px-3.5 py-2 border-b border-neutral-800 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-neutral-300">
                    <Globe className="w-3.5 h-3.5 text-neutral-400" aria-hidden="true" />
                    <span>{t('settings.language')}</span>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="language-toggle"
                    aria-label={`${t('settings.language')}: ${locale === 'en-US' ? t('settings.english') : t('settings.portuguese')}`}
                    onClick={() => void setLocale(locale === 'en-US' ? 'pt-BR' : 'en-US')}
                    className="flex items-center gap-1.5 px-2 py-1 rounded-sm bg-neutral-800 hover:bg-neutral-700 text-neutral-200 hover:text-white transition-colors text-[11px] font-medium cursor-pointer"
                  >
                    <span>{locale === 'en-US' ? t('settings.english') : t('settings.portuguese')}</span>
                  </button>
                </div>

                {/* Global Settings */}
                <div className="px-1 py-1 border-b border-neutral-800">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsUserMenuOpen(false);
                      onOpenSettings?.();
                    }}
                    aria-label={t('header.globalSettings')}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-neutral-300 hover:text-white hover:bg-neutral-800 rounded-md transition-colors text-left cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5 text-neutral-400 shrink-0" aria-hidden="true" />
                    <span>{t('header.globalSettings')}</span>
                  </button>
                </div>

                {/* Logout Action */}
                <div className="pt-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    aria-label={t('header.logout')}
                    className="w-full flex items-center gap-2 px-3.5 py-2 text-xs text-rose-400 hover:text-rose-300 hover:bg-neutral-800/80 transition-colors text-left cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{t('header.logout')}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
