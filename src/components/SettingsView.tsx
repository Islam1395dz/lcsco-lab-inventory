import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  FileDown,
  Globe,
  Layers,
  Megaphone,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useInventoryContext } from '../context/AuthContext';
import { updateOwnUserProfile } from '../services/inventoryService';
import { parseDisplayError } from '../firebase';
import { formatRoleLabel, formatTimestamp } from '../utils/formatters';
import { useLanguage } from '../context/LanguageContext';
import { downloadApplicationGuidePdf } from '../utils/pdfGuideGenerator';
import { DEFAULT_APP_CONTENT, NOTICE_TONE_OPTIONS } from '../data/appContentDefaults';
import {
  AppContentConfig,
  PermissionAction,
  PhysicalLocationConfig,
  STORAGE_CLASSIFICATIONS,
} from '../types/inventory';
import { Badge, Button, Modal, PageHeader } from './DesignSystem';

export interface SettingsViewProps {
  initialSection?: 'CALCULATOR' | 'GUIDE' | 'LABELS' | 'LOCATIONS' | 'PROFILE';
  labelPrintIds?: string[];
}

type SettingsSection = 'PROFILE' | 'STORAGE' | 'CONTENT' | 'TOOLS';

const SECTION_TABS: Array<{
  id: SettingsSection;
  labelEn: string;
  labelFr: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}> = [
  { id: 'PROFILE', labelEn: 'Profile', labelFr: 'Profil', icon: UserCheck },
  { id: 'STORAGE', labelEn: 'Storage', labelFr: 'Stockage', icon: Layers },
  {
    id: 'CONTENT',
    labelEn: 'Content & Appearance',
    labelFr: 'Contenu & Apparence',
    icon: Megaphone,
    adminOnly: true,
  },
  { id: 'TOOLS', labelEn: 'Tools & Data', labelFr: 'Outils & Données', icon: SlidersHorizontal },
];

const mapInitialSection = (section?: SettingsViewProps['initialSection']): SettingsSection => {
  if (section === 'PROFILE') return 'PROFILE';
  if (section === 'LOCATIONS') return 'STORAGE';
  if (section === 'LABELS' || section === 'CALCULATOR' || section === 'GUIDE') return 'TOOLS';
  return 'PROFILE';
};

const Card: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <div className={`rounded-xl border border-slate-200 bg-white p-5 ${className}`}>
    {children}
  </div>
);

export const SettingsView: React.FC<SettingsViewProps> = ({ initialSection }) => {
  const {
    profile,
    isAdmin,
    isPreviewMode,
    updatePreviewState,
    containers,
    physicalLocations,
    savePhysicalLocation,
    deletePhysicalLocation,
    resetDemoInventory,
    clearDemoInventory,
    canPerform,
    appContentConfig,
    updateAppContentConfig,
  } = useInventoryContext();
  const { language, setLanguage } = useLanguage();
  const isFr = language === 'fr';

  const canManageLocations = canPerform(PermissionAction.MANAGE_STORAGE_LOCATIONS);
  const [activeSection, setActiveSection] = useState<SettingsSection>(() =>
    mapInitialSection(initialSection)
  );
  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const [editingLoc, setEditingLoc] = useState<PhysicalLocationConfig | null>(null);
  const [locRoom, setLocRoom] = useState('204');
  const [locCabinet, setLocCabinet] = useState('FLAM-01');
  const [locLabel, setLocLabel] = useState('Flammable Cabinet');
  const [locStorageClass, setLocStorageClass] = useState<string>('Flammable solvent');
  const [locShelves, setLocShelves] = useState('1, 2, 3, 4');
  const [locPositions, setLocPositions] = useState('01, 02, 03, 04, 05, 06');
  const [contentDraft, setContentDraft] = useState<AppContentConfig>(appContentConfig);

  useEffect(() => {
    setActiveSection(mapInitialSection(initialSection));
  }, [initialSection]);

  useEffect(() => {
    if (profile) setFullName(profile.fullName);
  }, [profile]);

  useEffect(() => {
    setContentDraft(appContentConfig);
  }, [appContentConfig]);

  useEffect(() => {
    if (!isAdmin && activeSection === 'CONTENT') setActiveSection('PROFILE');
  }, [activeSection, isAdmin]);

  if (!profile) return null;

  const demoCount = containers.filter((c) => c.isDemoData).length;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      if (isPreviewMode) {
        updatePreviewState({
          currentProfile: {
            fullName: fullName.trim(),
            laboratoryIds: ['LCSCO'],
            lastLogin: new Date().toISOString(),
          },
        });
      } else {
        await updateOwnUserProfile({
          uid: profile.uid,
          fullName,
          laboratoryIds: ['LCSCO'],
        });
      }
      setMessage({
        type: 'success',
        text: isFr ? 'Profil enregistré.' : 'Profile saved.',
      });
    } catch (err) {
      setMessage({ type: 'error', text: parseDisplayError(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveContent = () => {
    updateAppContentConfig(contentDraft);
    setMessage({
      type: 'success',
      text: isFr
        ? 'Contenu et apparence enregistrés pour tous les utilisateurs.'
        : 'Content and appearance saved for all users.',
    });
  };

  const updateNotice = (partial: Partial<AppContentConfig['notice']>) => {
    setContentDraft((prev) => ({ ...prev, notice: { ...prev.notice, ...partial } }));
  };

  const updateNoticeItem = (lang: 'en' | 'fr', index: number, value: string) => {
    const key = lang === 'en' ? 'itemsEn' : 'itemsFr';
    updateNotice({
      [key]: contentDraft.notice[key].map((item, i) => (i === index ? value : item)),
    });
  };

  const addNoticeItem = (lang: 'en' | 'fr') => {
    const key = lang === 'en' ? 'itemsEn' : 'itemsFr';
    updateNotice({ [key]: [...contentDraft.notice[key], ''] });
  };

  const removeNoticeItem = (lang: 'en' | 'fr', index: number) => {
    const key = lang === 'en' ? 'itemsEn' : 'itemsFr';
    updateNotice({ [key]: contentDraft.notice[key].filter((_, i) => i !== index) });
  };

  const openLocationModal = (cfg?: PhysicalLocationConfig) => {
    if (cfg) {
      setEditingLoc(cfg);
      setLocRoom(cfg.room);
      setLocCabinet(cfg.cabinet);
      setLocLabel(cfg.cabinetLabel);
      setLocStorageClass(cfg.storageClassification);
      setLocShelves(cfg.shelves.join(', '));
      setLocPositions(cfg.positions.join(', '));
    } else {
      setEditingLoc({
        id: `CAB-${Date.now().toString(36).toUpperCase()}`,
        room: '204',
        cabinet: 'CAB-03',
        cabinetLabel: 'Synthesis Storage Cabinet',
        storageClassification: 'General synthesis cabinet',
        sides: ['Left', 'Right'],
        shelves: ['1', '2', '3', '4'],
        positions: ['01', '02', '03', '04', '05', '06'],
      });
      setLocRoom('204');
      setLocCabinet('CAB-03');
      setLocLabel('Synthesis Storage Cabinet');
      setLocStorageClass('General synthesis cabinet');
      setLocShelves('1, 2, 3, 4');
      setLocPositions('01, 02, 03, 04, 05, 06');
    }
  };

  const handleSaveLocation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLoc) return;
    const shelves = locShelves
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const positions = locPositions
      .split(',')
      .map((p) => p.trim().padStart(2, '0'))
      .filter(Boolean);

    savePhysicalLocation(
      {
        id: editingLoc.id,
        room: locRoom.trim() || '204',
        cabinet: locCabinet.trim().toUpperCase() || 'CAB-01',
        cabinetLabel: locLabel.trim() || 'Storage Cabinet',
        storageClassification: locStorageClass,
        sides: ['Left', 'Right'],
        shelves: shelves.length > 0 ? shelves : ['1', '2', '3'],
        positions: positions.length > 0 ? positions : ['01', '02', '03', '04'],
      },
      editingLoc.cabinet,
      editingLoc.room
    );
    setEditingLoc(null);
    setMessage({
      type: 'success',
      text: isFr
        ? `Emplacement enregistré : ${locCabinet.toUpperCase()} (${locRoom}).`
        : `Location saved: ${locCabinet.toUpperCase()} (${locRoom}).`,
    });
  };

  const visibleTabs = SECTION_TABS.filter((tab) => !tab.adminOnly || isAdmin);
  const initials = profile.fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader
        title={isFr ? 'Paramètres' : 'Settings'}
        subtitle={
          isFr
            ? 'Gérez votre profil, les emplacements et le contenu visible par le laboratoire.'
            : 'Manage your profile, storage locations and the content everyone sees.'
        }
      />

      <div className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1">
        {visibleTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id)}
              className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {isFr ? tab.labelFr : tab.labelEn}
            </button>
          );
        })}
      </div>

      {message && (
        <div
          className={`flex items-center justify-between rounded-lg border px-4 py-3 text-sm ${
            message.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{message.text}</span>
          </div>
          <button
            onClick={() => setMessage(null)}
            className="ml-4 text-xs font-medium underline"
          >
            {isFr ? 'Fermer' : 'Dismiss'}
          </button>
        </div>
      )}

      {activeSection === 'PROFILE' && (
        <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
          <Card className="text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-slate-900 text-lg font-bold text-white">
              {initials || 'LC'}
            </div>
            <h2 className="mt-3 text-base font-semibold text-slate-900">{profile.fullName}</h2>
            <div className="mt-1 flex justify-center">
              <Badge variant="teal">{formatRoleLabel(profile.role, language)}</Badge>
            </div>
            <dl className="mt-5 space-y-3 text-left text-xs">
              <div>
                <dt className="font-medium text-slate-500">{isFr ? 'Email' : 'Email'}</dt>
                <dd className="mt-0.5 truncate font-mono text-slate-800">{profile.email}</dd>
              </div>
              <div>
                <dt className="font-medium text-slate-500">
                  {isFr ? 'Dernière connexion' : 'Last login'}
                </dt>
                <dd className="mt-0.5 font-mono text-slate-800">
                  {formatTimestamp(profile.lastLogin)}
                </dd>
              </div>
            </dl>
          </Card>

          <Card>
            <h2 className="text-base font-semibold text-slate-900">
              {isFr ? 'Informations du compte' : 'Account details'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {isFr
                ? 'Votre identité est enregistrée dans le journal d’audit.'
                : 'Your identity is recorded in the immutable audit trail.'}
            </p>

            <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {isFr ? 'Nom complet' : 'Full name'}
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {isFr ? 'Adresse email' : 'Email address'}
                </label>
                <input
                  type="email"
                  disabled
                  value={profile.email}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-500"
                />
              </div>

              <div className="flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <Globe className="h-3.5 w-3.5 text-slate-400" />
                  {isFr ? 'Langue de l’interface' : 'Interface language'}
                </div>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
                  {(['fr', 'en'] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setLanguage(code)}
                      className={`rounded-md px-3 py-1 text-xs font-medium ${
                        language === code
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {code.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end">
                <Button type="submit" variant="primary" icon={<Save className="h-4 w-4" />} disabled={saving}>
                  {saving
                    ? isFr
                      ? 'Enregistrement...'
                      : 'Saving...'
                    : isFr
                    ? 'Enregistrer'
                    : 'Save changes'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {activeSection === 'STORAGE' && (
        <Card>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {isFr ? 'Emplacements de stockage' : 'Storage locations'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {isFr
                  ? 'Salle → Armoire → Côté → Étagère → Position.'
                  : 'Room → Cabinet → Side → Shelf → Position.'}
              </p>
            </div>
            {canManageLocations && (
              <Button
                variant="primary"
                size="sm"
                icon={<Plus className="h-4 w-4" />}
                onClick={() => openLocationModal()}
              >
                {isFr ? 'Ajouter une armoire' : 'Add cabinet'}
              </Button>
            )}
          </div>

          <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-2.5">{isFr ? 'Salle' : 'Room'}</th>
                  <th className="px-4 py-2.5">{isFr ? 'Armoire' : 'Cabinet'}</th>
                  <th className="px-4 py-2.5">{isFr ? 'Étagères' : 'Shelves'}</th>
                  <th className="px-4 py-2.5">{isFr ? 'Positions' : 'Positions'}</th>
                  {canManageLocations && <th className="px-4 py-2.5 text-right" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {physicalLocations.map((loc) => (
                  <tr key={loc.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                      {loc.room}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono font-bold text-slate-900">{loc.cabinet}</div>
                      <div className="text-xs text-slate-500">{loc.cabinetLabel}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      {loc.shelves.join(', ')}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      {loc.positions.join(', ')}
                    </td>
                    {canManageLocations && (
                      <td className="px-4 py-3 text-right">
                        <Button variant="ghost" size="sm" onClick={() => openLocationModal(loc)}>
                          {isFr ? 'Modifier' : 'Edit'}
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {activeSection === 'CONTENT' && isAdmin && (
        <div className="space-y-5">
          <Card>
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-700">
                <Megaphone className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {isFr ? 'Contenu visible par tous' : 'Content visible to everyone'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {isFr
                    ? 'Le directeur peut modifier, ajouter ou supprimer l’avis et le titre de l’application.'
                    : 'The Director can edit, add or remove the notice and the application title.'}
                </p>
              </div>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {isFr ? 'Titre de l’application (EN)' : 'Application title (EN)'}
                </label>
                <input
                  value={contentDraft.brandTitleEn}
                  onChange={(e) =>
                    setContentDraft((prev) => ({ ...prev, brandTitleEn: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {isFr ? 'Titre de l’application (FR)' : 'Application title (FR)'}
                </label>
                <input
                  value={contentDraft.brandTitleFr}
                  onChange={(e) =>
                    setContentDraft((prev) => ({ ...prev, brandTitleFr: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>
          </Card>

          <Card>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {isFr ? 'Avis du laboratoire' : 'Laboratory notice'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {isFr
                    ? 'Modifiez le texte, ajoutez des lignes ou retirez-les.'
                    : 'Edit the text, add lines or remove them.'}
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={contentDraft.notice.enabled}
                  onChange={(e) => updateNotice({ enabled: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                {isFr ? 'Afficher l’avis' : 'Show notice'}
              </label>
            </div>

            <div className="mt-4">
              <div className="mb-2 text-xs font-medium text-slate-700">
                {isFr ? 'Couleur' : 'Color'}
              </div>
              <div className="flex flex-wrap gap-2">
                {NOTICE_TONE_OPTIONS.map((option) => {
                  const active = contentDraft.notice.tone === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => updateNotice({ tone: option.value })}
                      className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className={`h-2.5 w-2.5 rounded-full ${option.swatch}`} />
                      {isFr ? option.labelFr : option.labelEn}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {isFr ? 'Étiquette (EN)' : 'Label (EN)'}
                </label>
                <input
                  value={contentDraft.notice.labelEn}
                  onChange={(e) => updateNotice({ labelEn: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {isFr ? 'Étiquette (FR)' : 'Label (FR)'}
                </label>
                <input
                  value={contentDraft.notice.labelFr}
                  onChange={(e) => updateNotice({ labelFr: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>
          </Card>

          <div className="grid gap-5 lg:grid-cols-2">
            {(['en', 'fr'] as const).map((lang) => {
              const key = lang === 'en' ? 'itemsEn' : 'itemsFr';
              return (
                <Card key={lang}>
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">
                      {lang === 'en' ? 'English lines' : 'Lignes françaises'}
                    </h3>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<Plus className="h-3.5 w-3.5" />}
                      onClick={() => addNoticeItem(lang)}
                    >
                      {isFr ? 'Ajouter' : 'Add'}
                    </Button>
                  </div>
                  <div className="mt-3 space-y-2">
                    {contentDraft.notice[key].map((item, index) => (
                      <div key={`${lang}-${index}`} className="flex gap-2">
                        <input
                          value={item}
                          onChange={(e) => updateNoticeItem(lang, index, e.target.value)}
                          className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => removeNoticeItem(lang, index)}
                          aria-label={isFr ? 'Supprimer' : 'Remove'}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </Card>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={() => {
                setContentDraft(DEFAULT_APP_CONTENT);
                updateAppContentConfig(DEFAULT_APP_CONTENT);
                setMessage({
                  type: 'success',
                  text: isFr ? 'Contenu par défaut restauré.' : 'Default content restored.',
                });
              }}
            >
              {isFr ? 'Restaurer les valeurs par défaut' : 'Restore defaults'}
            </Button>
            <Button
              variant="primary"
              icon={<Save className="h-4 w-4" />}
              onClick={handleSaveContent}
            >
              {isFr ? 'Publier les modifications' : 'Publish changes'}
            </Button>
          </div>
        </div>
      )}

      {activeSection === 'TOOLS' && (
        <div className="space-y-5">
          {(isAdmin || canManageLocations) && (
            <Card>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <Database className="h-4 w-4 text-teal-700" />
                    <h2 className="text-base font-semibold text-slate-900">
                      {isFr ? 'Données de démonstration' : 'Demo inventory data'}
                    </h2>
                    <Badge variant="neutral">
                      {demoCount} / {containers.length}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {isFr
                      ? 'Les données DEMO sont marquées et peuvent être restaurées ou supprimées.'
                      : 'DEMO items are marked and can be restored or cleared.'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<RefreshCw className="h-3.5 w-3.5" />}
                    onClick={() => {
                      resetDemoInventory();
                      setMessage({
                        type: 'success',
                        text: isFr ? 'Données DEMO restaurées.' : 'DEMO data restored.',
                      });
                    }}
                  >
                    {isFr ? 'Restaurer' : 'Restore'}
                  </Button>
                  {demoCount > 0 && (
                    <Button
                      variant="danger"
                      size="sm"
                      icon={<Trash2 className="h-3.5 w-3.5" />}
                      onClick={() => {
                        clearDemoInventory();
                        setMessage({
                          type: 'success',
                          text: isFr ? 'Données DEMO supprimées.' : 'DEMO data cleared.',
                        });
                      }}
                    >
                      {isFr ? 'Effacer' : 'Clear'}
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          )}

          <Card>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {isFr ? 'Manuel d’utilisation PDF' : 'PDF user guide'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {isFr
                    ? 'Téléchargez le guide complet des procédures du laboratoire.'
                    : 'Download the complete laboratory procedure guide.'}
                </p>
              </div>
              <Button
                variant="secondary"
                icon={<FileDown className="h-4 w-4" />}
                onClick={() => downloadApplicationGuidePdf('ALL')}
              >
                {isFr ? 'Télécharger le guide' : 'Download PDF'}
              </Button>
            </div>
          </Card>
        </div>
      )}

      <Modal
        open={Boolean(editingLoc)}
        onClose={() => setEditingLoc(null)}
        title={isFr ? 'Configurer un emplacement' : 'Configure storage location'}
        subtitle={
          isFr
            ? 'Chaque armoire inclut un côté gauche et un côté droit.'
            : 'Each cabinet includes separate Left and Right compartments.'
        }
      >
        <form onSubmit={handleSaveLocation} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {isFr ? 'Salle' : 'Room'} *
              </label>
              <input
                required
                value={locRoom}
                onChange={(e) => setLocRoom(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {isFr ? 'Code armoire' : 'Cabinet code'} *
              </label>
              <input
                required
                value={locCabinet}
                onChange={(e) => setLocCabinet(e.target.value.toUpperCase())}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isFr ? 'Nom descriptif' : 'Descriptive name'} *
            </label>
            <input
              required
              value={locLabel}
              onChange={(e) => setLocLabel(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isFr ? 'Classification de stockage' : 'Storage classification'}
            </label>
            <select
              value={locStorageClass}
              onChange={(e) => setLocStorageClass(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {STORAGE_CLASSIFICATIONS.map((sc) => (
                <option key={sc} value={sc}>
                  {sc}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {isFr ? 'Étagères (séparées par des virgules)' : 'Shelves (comma-separated)'}
              </label>
              <input
                required
                value={locShelves}
                onChange={(e) => setLocShelves(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {isFr ? 'Positions (séparées par des virgules)' : 'Positions (comma-separated)'}
              </label>
              <input
                required
                value={locPositions}
                onChange={(e) => setLocPositions(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            {editingLoc &&
            physicalLocations.some((p) => p.id === editingLoc.id) &&
            physicalLocations.length > 1 ? (
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={() => {
                  deletePhysicalLocation(editingLoc.id);
                  setEditingLoc(null);
                }}
              >
                {isFr ? 'Supprimer' : 'Delete'}
              </Button>
            ) : (
              <div />
            )}
            <div className="flex gap-2">
              <Button type="button" variant="secondary" onClick={() => setEditingLoc(null)}>
                {isFr ? 'Annuler' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary">
                {isFr ? 'Enregistrer' : 'Save'}
              </Button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
};
