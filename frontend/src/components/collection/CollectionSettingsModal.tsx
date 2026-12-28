'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  X,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertCircle,
  FileCode,
  Sliders,
  Shield,
  Link2,
  Copy,
  Check,
  PlusCircle,
  Edit3,
  Trash2,
  ShieldCheck,
  FolderGit2,
} from 'lucide-react';
import { ExecutionTarget } from '../request/TargetSelector';
import { apiFetch } from '@/lib/api/client';
import { Select } from '@/components/common/Select';
import { CollectionNodeDto, FolderNodeDto, RequestItemNodeDto } from '@/lib/treeApi';
import { CodeEditor } from '../common/CodeEditor';
import { AuthConfig } from '../request/RequestEditor';
import { useTranslation } from '@/hooks/useTranslation';
import { VariableGrid, VariableItem } from '../environment/VariableGrid';
import { useEnvironmentStore } from '@/stores/useEnvironmentStore';
import { useDeviceStore } from '@/stores/useDeviceStore';

export interface SyncReport {
  addedRequests: number;
  updatedRequests: number;
  fieldsAdded: number;
  fieldsRemoved: number;
  fieldsPreserved: number;
}

export type CollectionModalTab = 'general' | 'variables' | 'auth' | 'openapi' | 'dependencies';

export interface CollectionSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  collection?: CollectionNodeDto | null;
  isAgentOnline?: boolean;
  onSync?: (data: { specUrl?: string; specContent?: string }) => Promise<SyncReport>;
  onSave?: (data: {
    name?: string;
    defaultTarget?: ExecutionTarget;
    targetDeviceId?: string | null;
    auth?: AuthConfig;
    specUrl?: string;
    specContent?: string;
    variables?: VariableItem[];
  }) => Promise<void> | void;
  onSyncSuccess?: (report: SyncReport) => void;
}

interface StatCardConfig {
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  className?: string;
  getValue: (report: SyncReport) => number;
}

interface ChainedDependency {
  requestId: string;
  requestName: string;
  token: string;
  location: string;
}

function extractDependenciesFromCollection(col?: CollectionNodeDto | null): ChainedDependency[] {
  if (!col) return [];
  const results: ChainedDependency[] = [];

  const inspectRequest = (req: RequestItemNodeDto) => {
    const regex = /\{\{\$request\[["']([^"']+)["']\]\.([^}]+)\}\}/g;
    const checkText = (text: string | null | undefined, loc: string) => {
      if (!text) return;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(text)) !== null) {
        results.push({
          requestId: req.id,
          requestName: req.name,
          token: match[0],
          location: loc,
        });
      }
    };

    checkText(req.url, 'URL');
    checkText(req.headersJson, 'Headers');
    checkText(req.bodyContent, 'Body');
  };

  const walkFolders = (folders: FolderNodeDto[]) => {
    for (const f of folders) {
      f.requests?.forEach(inspectRequest);
      if (f.subFolders) walkFolders(f.subFolders);
    }
  };

  col.requests?.forEach(inspectRequest);
  if (col.folders) walkFolders(col.folders);

  return results;
}

export function CollectionSettingsModal({
  isOpen,
  onClose,
  collection,
  isAgentOnline = false,
  onSync,
  onSave,
  onSyncSuccess,
}: CollectionSettingsModalProps) {
  const { t } = useTranslation();
  const setCollectionVariablesForId = useEnvironmentStore((s) => s.setCollectionVariablesForId);
  const devices = useDeviceStore((s) => s.devices);
  const activeDeviceId = useDeviceStore((s) => s.activeDeviceId);
  const [activeTab, setActiveTab] = useState<CollectionModalTab>('general');
  const [name, setName] = useState('');
  const [defaultTarget, setDefaultTarget] = useState<ExecutionTarget>('Inherit');
  const [targetDeviceId, setTargetDeviceId] = useState<string | null>(null);
  const [auth, setAuth] = useState<AuthConfig>({ type: 'none' });
  const [specUrl, setSpecUrl] = useState('');
  const [specContent, setSpecContent] = useState('');
  const [variables, setVariables] = useState<VariableItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<SyncReport | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  const statConfigs: StatCardConfig[] = [
    {
      key: 'addedRequests',
      label: t('collectionSettings.addedRequests'),
      icon: PlusCircle,
      color: 'text-emerald-400',
      getValue: (r) => r.addedRequests,
    },
    {
      key: 'updatedRequests',
      label: t('collectionSettings.updatedRequests'),
      icon: Edit3,
      color: 'text-blue-400',
      getValue: (r) => r.updatedRequests,
    },
    {
      key: 'fieldsAdded',
      label: t('collectionSettings.fieldsAdded'),
      icon: PlusCircle,
      color: 'text-teal-400',
      getValue: (r) => r.fieldsAdded,
    },
    {
      key: 'fieldsRemoved',
      label: t('collectionSettings.fieldsRemoved'),
      icon: Trash2,
      color: 'text-rose-400',
      getValue: (r) => r.fieldsRemoved,
    },
    {
      key: 'fieldsPreserved',
      label: t('collectionSettings.fieldsPreserved'),
      icon: ShieldCheck,
      color: 'text-amber-400',
      className: 'col-span-2 sm:col-span-1',
      getValue: (r) => r.fieldsPreserved,
    },
  ];

  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const modalContentRef = useRef<HTMLDivElement>(null);
  const previousActiveElementRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  const isBusy = isLoading || isSaving;

  // Extract chained tokens from current collection
  const dependencies = useMemo(() => {
    return extractDependenciesFromCollection(collection);
  }, [collection]);

  useEffect(() => {
    if (isOpen && collection) {
      setName(collection.name || '');
      setDefaultTarget(collection.defaultTarget || 'Inherit');
      setTargetDeviceId(collection.targetDeviceId || null);
      setSpecUrl(collection.openApiSpecUrl || '');
      setSpecContent((collection as { openApiSpecContent?: string | null })?.openApiSpecContent || '');
      setAuth((collection as { auth?: AuthConfig })?.auth || { type: 'none' });
      setError(null);
      setReport(null);
      setActiveTab('general');
      const loadedVars = useEnvironmentStore.getState().getCollectionVariablesForId(collection.id);
      const colVars = (collection as { variables?: VariableItem[] })?.variables;
      if (loadedVars.length === 0 && Array.isArray(colVars) && colVars.length > 0) {
        setCollectionVariablesForId(collection.id, colVars);
        setVariables([...colVars]);
      } else {
        setVariables([...loadedVars]);
      }
    }
  }, [isOpen, collection, setCollectionVariablesForId]);

  const handleVariablesChange = (updatedVars: VariableItem[]) => {
    setVariables(updatedVars);
    if (collection?.id) {
      setCollectionVariablesForId(collection.id, updatedVars);
    }
  };

  const collectionTargetValue = useMemo(() => {
    if (defaultTarget === 'Inherit') return 'inherit';
    if (defaultTarget === 'Server') return 'server';
    if (defaultTarget === 'Agent') {
      if (targetDeviceId) return `device:${targetDeviceId}`;
      return 'active_device';
    }
    return 'inherit';
  }, [defaultTarget, targetDeviceId]);

  const handleCollectionTargetChange = (val: string) => {
    if (val === 'inherit' || val === 'Inherit') {
      setDefaultTarget('Inherit');
      setTargetDeviceId(null);
    } else if (val === 'server' || val === 'Server') {
      setDefaultTarget('Server');
      setTargetDeviceId(null);
    } else if (val === 'active_device' || val === 'Agent') {
      setDefaultTarget('Agent');
      setTargetDeviceId(null);
    } else if (val.startsWith('device:')) {
      const devId = val.replace('device:', '');
      setDefaultTarget('Agent');
      setTargetDeviceId(devId);
    }
  };

  const isSelectedTargetOnline = useMemo(() => {
    if (defaultTarget !== 'Agent') return false;
    if (targetDeviceId) {
      const dev = devices.find((d) => d.id === targetDeviceId);
      return Boolean(dev && dev.isOnline && !dev.isRevoked);
    }
    return isAgentOnline;
  }, [defaultTarget, targetDeviceId, devices, isAgentOnline]);

  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      previousActiveElementRef.current = (document.activeElement as HTMLElement) || null;
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      if (previousActiveElementRef.current && typeof previousActiveElementRef.current.focus === 'function') {
        previousActiveElementRef.current.focus();
      }
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBusy) {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'Tab') {
        if (!modalContentRef.current) return;
        const focusableElements = Array.from(
          modalContentRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true');

        if (focusableElements.length === 0) return;

        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === firstElement || !modalContentRef.current.contains(document.activeElement)) {
            e.preventDefault();
            lastElement.focus();
          }
        } else {
          if (document.activeElement === lastElement) {
            e.preventDefault();
            firstElement.focus();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isBusy, onClose]);

  const handleCopyToken = async (token: string) => {
    try {
      await navigator.clipboard.writeText(token);
      setCopiedToken(token);
      setTimeout(() => setCopiedToken(null), 2000);
    } catch {
      // fallback
    }
  };

  const handleSyncClick = async () => {
    if (!collection) return;
    const trimmedUrl = specUrl.trim();
    const trimmedContent = specContent.trim();

    if (!trimmedUrl && !trimmedContent) {
      setError(t('collectionSettings.urlOrContentRequired'));
      return;
    }

    if (trimmedUrl && !/^https?:\/\//i.test(trimmedUrl)) {
      setError(t('collectionSettings.invalidUrl'));
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      let syncResult: SyncReport;
      if (onSync) {
        syncResult = await onSync({
          specUrl: trimmedUrl || undefined,
          specContent: trimmedContent || undefined,
        });
      } else {
        const res = await apiFetch(`/api/collections/${collection.id}/sync`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            specUrl: trimmedUrl || undefined,
            specContent: trimmedContent || undefined,
          }),
        });

        if (!res.ok) {
          let errDetail = t('collectionSettings.syncFailed');
          try {
            const json = await res.json();
            errDetail = json.detail || json.title || json.message || errDetail;
          } catch {
            const text = await res.text();
            if (text) errDetail = text;
          }
          throw new Error(errDetail);
        }

        syncResult = await res.json();
      }

      setReport(syncResult);
      onSyncSuccess?.(syncResult);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t('collectionSettings.unexpectedSyncError');
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveClick = async () => {
    if (!collection) return;
    setIsSaving(true);
    setError(null);
    try {
      await onSave?.({
        name: name.trim() || collection.name,
        defaultTarget,
        targetDeviceId,
        auth,
        specUrl: specUrl.trim() || undefined,
        specContent: specContent.trim() || undefined,
        variables,
      });
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t('collectionSettings.saveFailed');
      setError(msg);
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen || !collection) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="collection-settings-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 animate-in fade-in duration-150"
    >
      <div
        ref={modalContentRef}
        className="bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl max-w-2xl w-full flex flex-col max-h-[90vh] overflow-hidden text-neutral-200"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-neutral-800 bg-neutral-950/60 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-400">
              <Sliders className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 id="collection-settings-title" className="text-sm font-semibold text-white">
                {t('collectionSettings.title')}
              </h2>
              <span className="text-[11px] text-neutral-400 truncate max-w-xs block">
                {collection.name}
              </span>
            </div>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            aria-label={t('collectionSettings.closeAria')}
            onClick={onClose}
            disabled={isBusy}
            className="p-1 rounded-md text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors disabled:opacity-40"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Tabs Bar */}
        <div
          role="tablist"
          aria-label={t('collectionSettings.tabsAria')}
          className="flex border-b border-neutral-800 bg-neutral-950/30 px-5 shrink-0 overflow-x-auto scrollbar-none"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'general'}
            onClick={() => setActiveTab('general')}
            className={`flex items-center gap-2 py-2.5 px-3 text-xs font-medium border-b-2 transition-colors shrink-0 whitespace-nowrap ${
              activeTab === 'general'
                ? 'border-blue-500 text-white font-semibold'
                : 'border-transparent text-neutral-400 hover:text-neutral-200'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('collectionSettings.generalTab')}</span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-collection-variables"
            aria-controls="panel-collection-variables"
            aria-selected={activeTab === 'variables'}
            onClick={() => setActiveTab('variables')}
            className={`flex items-center gap-2 py-2.5 px-3 text-xs font-medium border-b-2 transition-colors shrink-0 whitespace-nowrap ${
              activeTab === 'variables'
                ? 'border-blue-500 text-white font-semibold'
                : 'border-transparent text-neutral-400 hover:text-neutral-200'
            }`}
          >
            <FolderGit2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('collection.variablesTab')}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'auth'}
            onClick={() => setActiveTab('auth')}
            className={`flex items-center gap-2 py-2.5 px-3 text-xs font-medium border-b-2 transition-colors shrink-0 whitespace-nowrap ${
              activeTab === 'auth'
                ? 'border-blue-500 text-white font-semibold'
                : 'border-transparent text-neutral-400 hover:text-neutral-200'
            }`}
          >
            <Shield className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('collectionSettings.authTab')}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'openapi'}
            onClick={() => setActiveTab('openapi')}
            className={`flex items-center gap-2 py-2.5 px-3 text-xs font-medium border-b-2 transition-colors shrink-0 whitespace-nowrap ${
              activeTab === 'openapi'
                ? 'border-blue-500 text-white font-semibold'
                : 'border-transparent text-neutral-400 hover:text-neutral-200'
            }`}
          >
            <FileCode className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('collectionSettings.openapiTab')}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'dependencies'}
            onClick={() => setActiveTab('dependencies')}
            className={`flex items-center gap-2 py-2.5 px-3 text-xs font-medium border-b-2 transition-colors shrink-0 whitespace-nowrap ${
              activeTab === 'dependencies'
                ? 'border-blue-500 text-white font-semibold'
                : 'border-transparent text-neutral-400 hover:text-neutral-200'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('collectionSettings.dependenciesTab')}</span>
            {dependencies.length > 0 && (
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-blue-500/20 text-blue-300 font-mono">
                {dependencies.length}
              </span>
            )}
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-950/60 border border-rose-800 text-rose-300 text-xs flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" aria-hidden="true" />
              <div className="flex-1">{error}</div>
            </div>
          )}

          {/* TAB 1: GERAL & ALVO */}
          {activeTab === 'general' && (
            <div className="space-y-4 animate-in fade-in duration-100">
              <div className="space-y-1.5">
                <label htmlFor="collection-name-input" className="text-xs font-medium text-neutral-300 block">
                  {t('collectionSettings.collectionNameLabel')}
                </label>
                <input
                  id="collection-name-input"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={isBusy}
                  placeholder={t('collectionSettings.collectionNamePlaceholder')}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-xs text-neutral-100 placeholder-neutral-500 focus:outline-hidden focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div className="space-y-1.5 pt-2 border-t border-neutral-800/80">
                <label htmlFor="collection-target-select" className="text-xs font-medium text-neutral-300 block">
                  {t('collectionSettings.defaultTargetLabel')}
                </label>
                <p className="text-[11px] text-neutral-400 mb-2">
                  {t('collectionSettings.defaultTargetDesc')}
                </p>
                <div className="flex items-center gap-2">
                  <Select
                    id="collection-target-select"
                    sizeVariant="sm"
                    aria-label={t('request.targetExecution')}
                    value={collectionTargetValue}
                    onChange={(e) => handleCollectionTargetChange(e.target.value)}
                    disabled={isBusy}
                    className="w-full sm:w-64"
                  >
                    <option value="inherit">{t('collectionSettings.targetInheritGlobal')}</option>
                    <option value="server">{t('collectionSettings.targetServer')}</option>
                    <option value="active_device">{t('collectionSettings.targetActiveDevice')}</option>
                    {devices
                      .filter((d) => !d.isRevoked)
                      .map((d) => (
                        <option key={d.id} value={`device:${d.id}`}>
                          {d.name} {d.isOnline ? '(Online)' : '(Offline)'}
                        </option>
                      ))}
                  </Select>

                  {defaultTarget === 'Agent' && (
                    <span
                      role="status"
                      data-testid="collection-target-agent-pulse"
                      className={`h-2.5 w-2.5 rounded-full transition-colors ${
                        isSelectedTargetOnline ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'
                      }`}
                      title={isSelectedTargetOnline ? t('request.agentConnected') : t('request.agentDisconnected')}
                      aria-label={isSelectedTargetOnline ? t('request.agentConnected') : t('request.agentDisconnected')}
                    />
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: VARIÁVEIS */}
          {activeTab === 'variables' && (
            <div
              role="tabpanel"
              id="panel-collection-variables"
              aria-labelledby="tab-collection-variables"
              className="space-y-4 animate-in fade-in duration-100 min-h-[300px] flex flex-col"
            >
              <VariableGrid
                variables={variables}
                onChange={handleVariablesChange}
                title={t('collection.variablesTitle')}
                description={t('collection.variablesDescription')}
                isReadOnly={isBusy}
              />
            </div>
          )}

          {/* TAB 3: AUTENTICAÇÃO */}
          {activeTab === 'auth' && (
            <div className="space-y-4 animate-in fade-in duration-100">
              <p className="text-xs text-neutral-400">
                {t('collectionSettings.authDesc')}
              </p>

              <div className="space-y-1.5">
                <label htmlFor="collection-auth-type-select" className="text-xs font-medium text-neutral-300 block">
                  {t('collectionSettings.authTypeLabel')}
                </label>
                <select
                  id="collection-auth-type-select"
                  aria-label={t('collectionSettings.authTypeLabel')}
                  value={auth.type}
                  disabled={isBusy}
                  onChange={(e) => setAuth((prev) => ({ ...prev, type: e.target.value as AuthConfig['type'] }))}
                  className="bg-neutral-950 border border-neutral-800 text-xs rounded-lg px-3 py-2 text-neutral-200 outline-hidden focus:ring-1 focus:ring-blue-500 block w-full sm:w-64"
                >
                  <option value="none">{t('collectionSettings.authNone')}</option>
                  <option value="bearer">{t('collectionSettings.authBearer')}</option>
                  <option value="basic">{t('collectionSettings.authBasic')}</option>
                  <option value="apikey">{t('collectionSettings.authApiKey')}</option>
                </select>
              </div>

              {auth.type === 'bearer' && (
                <div className="space-y-1.5">
                  <label htmlFor="collection-bearer-token" className="text-xs font-medium text-neutral-300 block">
                    {t('collectionSettings.tokenLabel')}
                  </label>
                  <input
                    id="collection-bearer-token"
                    type="text"
                    aria-label={t('collectionSettings.tokenAria')}
                    placeholder={t('collectionSettings.tokenPlaceholder')}
                    value={auth.token || ''}
                    disabled={isBusy}
                    onChange={(e) => setAuth((prev) => ({ ...prev, token: e.target.value }))}
                    className="w-full sm:w-96 bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-xs text-neutral-200 font-mono outline-hidden focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              )}

              {auth.type === 'basic' && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label htmlFor="collection-basic-username" className="text-xs font-medium text-neutral-300 block">
                      {t('collectionSettings.usernameLabel')}
                    </label>
                    <input
                      id="collection-basic-username"
                      type="text"
                      aria-label={t('collectionSettings.usernameAria')}
                      placeholder={t('collectionSettings.usernamePlaceholder')}
                      value={auth.username || ''}
                      disabled={isBusy}
                      onChange={(e) => setAuth((prev) => ({ ...prev, username: e.target.value }))}
                      className="w-full sm:w-80 bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-xs text-neutral-200 outline-hidden focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="collection-basic-password" className="text-xs font-medium text-neutral-300 block">
                      {t('collectionSettings.passwordLabel')}
                    </label>
                    <input
                      id="collection-basic-password"
                      type="password"
                      aria-label={t('collectionSettings.passwordAria')}
                      placeholder={t('collectionSettings.passwordPlaceholder')}
                      value={auth.password || ''}
                      disabled={isBusy}
                      onChange={(e) => setAuth((prev) => ({ ...prev, password: e.target.value }))}
                      className="w-full sm:w-80 bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-xs text-neutral-200 outline-hidden focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>
              )}

              {auth.type === 'apikey' && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label htmlFor="collection-apikey-key" className="text-xs font-medium text-neutral-300 block">
                      {t('collectionSettings.apiKeyNameLabel')}
                    </label>
                    <input
                      id="collection-apikey-key"
                      type="text"
                      aria-label={t('collectionSettings.apiKeyNameAria')}
                      placeholder={t('collectionSettings.apiKeyNamePlaceholder')}
                      value={auth.key || ''}
                      disabled={isBusy}
                      onChange={(e) => setAuth((prev) => ({ ...prev, key: e.target.value }))}
                      className="w-full sm:w-80 bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-xs text-neutral-200 font-mono outline-hidden focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="collection-apikey-value" className="text-xs font-medium text-neutral-300 block">
                      {t('collectionSettings.apiKeyValueLabel')}
                    </label>
                    <input
                      id="collection-apikey-value"
                      type="text"
                      aria-label={t('collectionSettings.apiKeyValueAria')}
                      placeholder={t('collectionSettings.apiKeyValuePlaceholder')}
                      value={auth.value || ''}
                      disabled={isBusy}
                      onChange={(e) => setAuth((prev) => ({ ...prev, value: e.target.value }))}
                      className="w-full sm:w-80 bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-xs text-neutral-200 font-mono outline-hidden focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: OPENAPI / SYNC */}
          {activeTab === 'openapi' && (
            <div className="space-y-4 animate-in fade-in duration-100">
              <div className="space-y-1.5">
                <label htmlFor="openapi-spec-url" className="text-xs font-medium text-neutral-300 block">
                  {t('collectionSettings.openApiUrlLabel')}
                </label>
                <input
                  id="openapi-spec-url"
                  type="url"
                  placeholder={t('collectionSettings.openApiUrlPlaceholder')}
                  value={specUrl}
                  disabled={isBusy}
                  onChange={(e) => {
                    setSpecUrl(e.target.value);
                    if (error) setError(null);
                  }}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-xs text-neutral-100 placeholder-neutral-500 focus:outline-hidden focus:ring-1 focus:ring-blue-500 font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-neutral-300 block">
                  {t('collectionSettings.openApiContentLabel')}
                </label>
                <CodeEditor
                  value={specContent}
                  onChange={(val) => {
                    setSpecContent(val);
                    if (error) setError(null);
                  }}
                  language="json"
                  placeholder={t('collectionSettings.openApiContentPlaceholder')}
                  ariaLabel={t('collectionSettings.openApiContentAria')}
                  testId="openapi-code-editor"
                  minHeight="140px"
                  maxHeight="240px"
                  disabled={isBusy}
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={handleSyncClick}
                  disabled={isBusy || (!specUrl.trim() && !specContent.trim())}
                  className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-500 text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed shadow-xs"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                  <span>{isLoading ? t('collectionSettings.syncingButton') : t('collectionSettings.syncButton')}</span>
                </button>
              </div>

              {report && (
                <div data-testid="sync-report-section" className="pt-3 border-t border-neutral-800 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{t('collectionSettings.syncReportTitle')}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {statConfigs.map((c) => {
                      const Icon = c.icon;
                      return (
                        <div key={c.key} className="p-2.5 rounded-lg bg-neutral-950 border border-neutral-800 flex items-center gap-2">
                          <Icon className={`w-4 h-4 ${c.color} shrink-0`} />
                          <div>
                            <span className="text-[10px] text-neutral-400 block">{c.label}</span>
                            <span className="text-xs font-bold text-white font-mono">{c.getValue(report)}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: VÍNCULOS & DEPENDÊNCIAS */}
          {activeTab === 'dependencies' && (
            <div className="space-y-4 animate-in fade-in duration-100">
              <p className="text-xs text-neutral-400">
                {t('collectionSettings.dependenciesDesc')}
              </p>

              {dependencies.length === 0 ? (
                <div className="p-6 text-center border border-dashed border-neutral-800 rounded-lg bg-neutral-950/40">
                  <Link2 className="w-6 h-6 text-neutral-600 mx-auto mb-2" />
                  <h4 className="text-xs font-medium text-neutral-300 mb-1">
                    {t('collectionSettings.noDependencies')}
                  </h4>
                  <p className="text-[11px] text-neutral-500 max-w-sm mx-auto">
                    {t('collectionSettings.dependenciesHint')}
                  </p>
                </div>
              ) : (
                <div className="border border-neutral-800 rounded-lg overflow-hidden divide-y divide-neutral-800 bg-neutral-950/60">
                  {dependencies.map((dep, idx) => (
                    <div key={`${dep.requestId}-${idx}`} className="p-3 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-white">{dep.requestName}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-neutral-800 text-neutral-400">
                            {dep.location}
                          </span>
                        </div>
                        <code className="text-[11px] text-blue-300 font-mono mt-0.5 block truncate max-w-md">
                          {dep.token}
                        </code>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyToken(dep.token)}
                        className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-sm bg-neutral-800 hover:bg-neutral-700 text-neutral-200 transition-colors shrink-0"
                      >
                        {copiedToken === dep.token ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="text-emerald-400">{t('collectionSettings.copied')}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>{t('collectionSettings.copy')}</span>
                          </>
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Unified Footer */}
        <div className="flex items-center justify-end gap-2.5 px-5 py-3 border-t border-neutral-800 bg-neutral-950/60 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            className="px-3.5 py-1.5 text-xs font-medium rounded-lg text-neutral-300 hover:text-white hover:bg-neutral-800 transition-colors disabled:opacity-40"
          >
            {t('collectionSettings.cancel')}
          </button>
          <button
            type="button"
            onClick={handleSaveClick}
            disabled={isBusy}
            className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-500 text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed shadow-xs"
          >
            {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{isSaving ? t('collectionSettings.savingChanges') : t('collectionSettings.saveChanges')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
