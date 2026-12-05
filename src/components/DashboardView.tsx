import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock3,
  FileBarChart,
  FlaskConical,
  Map as MapIcon,
  QrCode,
  Repeat,
  SlidersHorizontal,
  Trash2,
  UserCircle,
} from 'lucide-react';
import { useInventoryContext } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  ContainerStatus,
  StockRuptureStatus,
  TransactionType,
} from '../types/inventory';
import { formatRoleLabel } from '../utils/formatters';
import { Button } from './DesignSystem';

interface DashboardViewProps {
  onSelectContainer: (containerId: string) => void;
  onNavigate: (view: any) => void;
}

type Severity = 'critical' | 'warning' | 'info';

interface AlertItem {
  key: string;
  severity: Severity;
  title: string;
  identifier: string;
  quantity?: string;
  location?: string;
  reason: string;
  containerId?: string;
  route?: 'inventory' | 'requests' | 'history';
}

interface ActivityItem {
  key: string;
  kind: 'movement' | 'request' | 'approval' | 'registration' | 'rupture' | 'disposal' | 'adjustment';
  title: string;
  item: string;
  user: string;
  timestamp: unknown;
  containerId?: string;
  route?: 'requests' | 'history';
}

function toMillis(value: unknown): number {
  if (!value) return 0;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value).getTime();
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  const candidate = value as { toDate?: () => Date; seconds?: number };
  if (typeof candidate.toDate === 'function') return candidate.toDate().getTime();
  if (typeof candidate.seconds === 'number') return candidate.seconds * 1000;
  return 0;
}

function humanizeStatus(status: string): string {
  return status
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

const SEVERITY_STYLES: Record<Severity, { badge: string; icon: string }> = {
  critical: {
    badge: 'border-rose-200 bg-rose-50 text-rose-800',
    icon: 'bg-rose-50 text-rose-700',
  },
  warning: {
    badge: 'border-amber-200 bg-amber-50 text-amber-800',
    icon: 'bg-amber-50 text-amber-700',
  },
  info: {
    badge: 'border-slate-200 bg-slate-100 text-slate-700',
    icon: 'bg-slate-100 text-slate-600',
  },
};

const ACTIVITY_STYLES: Record<
  ActivityItem['kind'],
  { icon: React.ReactNode; tone: string }
> = {
  movement: { icon: <Repeat className="h-3.5 w-3.5" />, tone: 'bg-emerald-50 text-emerald-700' },
  request: { icon: <ClipboardList className="h-3.5 w-3.5" />, tone: 'bg-blue-50 text-blue-700' },
  approval: { icon: <CheckCircle2 className="h-3.5 w-3.5" />, tone: 'bg-emerald-50 text-emerald-700' },
  registration: { icon: <FlaskConical className="h-3.5 w-3.5" />, tone: 'bg-teal-50 text-teal-700' },
  rupture: { icon: <AlertTriangle className="h-3.5 w-3.5" />, tone: 'bg-rose-50 text-rose-700' },
  disposal: { icon: <Trash2 className="h-3.5 w-3.5" />, tone: 'bg-amber-50 text-amber-700' },
  adjustment: { icon: <SlidersHorizontal className="h-3.5 w-3.5" />, tone: 'bg-slate-100 text-slate-600' },
};

const STATUS_COLORS: Record<string, string> = {
  [ContainerStatus.NORMAL]: 'bg-emerald-500',
  [ContainerStatus.LOW_STOCK]: 'bg-amber-500',
  [ContainerStatus.NEARLY_EMPTY]: 'bg-orange-500',
  [ContainerStatus.NEEDS_IDENTIFICATION]: 'bg-blue-500',
  [ContainerStatus.QUARANTINED]: 'bg-rose-500',
  [ContainerStatus.DISPOSAL_REQUIRED]: 'bg-red-600',
  [ContainerStatus.EXPIRED]: 'bg-slate-500',
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  onSelectContainer,
  onNavigate,
}) => {
  const {
    profile,
    containers,
    products,
    transactions,
    adjustmentRequests,
    disposalRequests,
    purchaseRequests,
    stockRuptureRequests,
    allUsers,
    dataLoading,
    isTechnician,
    isPhdStudent,
  } = useInventoryContext();

  const { language, tr } = useLanguage();
  const locale = language === 'fr' ? 'fr-FR' : 'en-GB';

  const productMap = useMemo(() => {
    const map = new Map<string, (typeof products)[0]>();
    products.forEach((product) => map.set(product.productId, product));
    return map;
  }, [products]);

  const containerMap = useMemo(() => {
    const map = new Map<string, (typeof containers)[0]>();
    containers.forEach((container) => map.set(container.containerId, container));
    return map;
  }, [containers]);

  const userMap = useMemo(() => {
    const map = new Map<string, string>();
    allUsers.forEach((user) => map.set(user.uid, user.fullName));
    return map;
  }, [allUsers]);

  const now = new Date();
  const currentDate = now.toLocaleDateString(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const lowStockIds = new Set(
    containers
      .filter(
        (container) =>
          container.status === ContainerStatus.LOW_STOCK ||
          container.status === ContainerStatus.NEARLY_EMPTY
      )
      .map((container) => container.containerId)
  );
  containers.forEach((container) => {
    const product = productMap.get(container.productId);
    if (product && product.minimumStock > 0 && container.currentQuantity <= product.minimumStock) {
      lowStockIds.add(container.containerId);
    }
  });
  const lowOrNearlyEmpty = containers.filter((container) =>
    lowStockIds.has(container.containerId)
  );

  const expiredContainers = containers.filter((container) => {
    const expiry = new Date(container.expiryDate).getTime();
    return !Number.isNaN(expiry) && expiry < now.getTime();
  });
  const expiringContainers = containers.filter((container) => {
    const expiry = new Date(container.expiryDate).getTime();
    if (Number.isNaN(expiry)) return false;
    const days = (expiry - now.getTime()) / (1000 * 3600 * 24);
    return days >= 0 && days <= 180;
  });
  const expiredOrExpiring = [...expiredContainers, ...expiringContainers].sort(
    (a, b) => new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime()
  );

  const pendingAdjustments = adjustmentRequests.filter((request) => request.status === 'PENDING');
  const pendingDisposals = disposalRequests.filter((request) => request.status === 'REQUESTED');
  const pendingPurchases = purchaseRequests.filter((request) => request.status === 'REQUESTED');
  const activeRuptures = stockRuptureRequests.filter(
    (rupture) =>
      rupture.status !== StockRuptureStatus.RESOLVED &&
      rupture.status !== StockRuptureStatus.REJECTED
  );

  const myPurchaseRequests = purchaseRequests.filter(
    (request) => request.requestedByUid === profile?.uid
  );
  const myDisposalRequests = disposalRequests.filter(
    (request) => request.requestedByUid === profile?.uid
  );
  const myOpenPurchases = myPurchaseRequests.filter((request) => request.status !== 'RECEIVED');
  const myOpenDisposals = myDisposalRequests.filter(
    (request) => request.status !== 'DISPOSED' && request.status !== 'REJECTED'
  );

  const totalPendingRequests = isPhdStudent
    ? myOpenPurchases.length + myOpenDisposals.length
    : isTechnician
    ? pendingAdjustments.length +
      activeRuptures.length +
      purchaseRequests.filter((p) => p.status === 'APPROVED' || p.status === 'ORDERED').length
    : pendingPurchases.length +
      pendingDisposals.length +
      pendingAdjustments.length +
      activeRuptures.length;

  const roleLabel = profile ? formatRoleLabel(profile.role, language) : '';

  const alerts = useMemo<AlertItem[]>(() => {
    const items: AlertItem[] = [];
    const seen = new Set<string>();

    const pushContainerAlert = (
      containerId: string,
      severity: Severity,
      reason: string
    ) => {
      if (seen.has(containerId)) return;
      seen.add(containerId);
      const container = containerMap.get(containerId);
      const product = container ? productMap.get(container.productId) : undefined;
      if (!container) return;
      items.push({
        key: `container-${containerId}`,
        severity,
        title: product?.chemicalName || container.productId,
        identifier: `${container.containerId}${
          product?.casNumber ? ` · CAS ${product.casNumber}` : ''
        }`,
        quantity: `${container.currentQuantity} ${container.unit}`,
        location:
          container.location.code ||
          `${container.location.unit} · L${container.location.shelf} · ${container.location.side}`,
        reason,
        containerId,
      });
    };

    activeRuptures.forEach((rupture) => {
      const container = containerMap.get(rupture.containerId);
      if (container) {
        pushContainerAlert(rupture.containerId, 'critical', tr('Stock rupture', 'Rupture de stock'));
      } else {
        items.push({
          key: `rupture-${rupture.ruptureId}`,
          severity: 'critical',
          title: rupture.chemicalName,
          identifier: rupture.containerId,
          quantity: `${rupture.currentInventoryQuantity} ${rupture.unit}`,
          location: rupture.locationCode,
          reason: tr('Stock rupture', 'Rupture de stock'),
          route: 'requests',
        });
      }
    });

    expiredContainers.forEach((container) =>
      pushContainerAlert(container.containerId, 'critical', tr('Expired', 'Expiré'))
    );

    lowOrNearlyEmpty.forEach((container) =>
      pushContainerAlert(container.containerId, 'warning', tr('Low stock', 'Stock faible'))
    );

    expiringContainers.forEach((container) =>
      pushContainerAlert(container.containerId, 'warning', tr('Expiring soon', 'Expire bientôt'))
    );

    pendingDisposals.forEach((request) => {
      const container = containerMap.get(request.containerId);
      const product = container ? productMap.get(container.productId) : undefined;
      items.push({
        key: `disposal-${request.disposalId}`,
        severity: 'warning',
        title: request.chemicalName || product?.chemicalName || request.containerId,
        identifier: request.containerId,
        quantity: `${request.quantity} ${request.unit}`,
        location: request.locationCode,
        reason: tr('Disposal request', "Demande d'élimination"),
        containerId: container?.containerId,
        route: container ? undefined : 'requests',
      });
    });

    return items.slice(0, 8);
  }, [
    activeRuptures,
    containerMap,
    expiredContainers,
    expiringContainers,
    lowOrNearlyEmpty,
    pendingDisposals,
    productMap,
    tr,
  ]);

  const activities = useMemo<ActivityItem[]>(() => {
    const items: ActivityItem[] = [];

    transactions.forEach((tx) => {
      const product = productMap.get(tx.productId);
      const title =
        tx.type === TransactionType.WITHDRAWAL
          ? tr('Reagent consumed', 'Réactif consommé')
          : tx.type === TransactionType.ADDITION
          ? tr('Stock received', 'Stock reçu')
          : tx.type === TransactionType.TRANSFER
          ? tr('Location updated', 'Emplacement modifié')
          : tx.type === TransactionType.STATUS_CHANGE
          ? tr('Status changed', 'Statut modifié')
          : tr('Stock corrected', 'Stock corrigé');
      items.push({
        key: `tx-${tx.transactionId}`,
        kind: 'movement',
        title,
        item: `${product?.chemicalName || tx.productId} · ${tx.containerId}`,
        user: tx.userName.split('(')[0].trim(),
        timestamp: tx.timestamp,
        containerId: tx.containerId,
      });
    });

    containers.forEach((container) => {
      const product = productMap.get(container.productId);
      items.push({
        key: `registration-${container.containerId}`,
        kind: 'registration',
        title: tr('Reagent registered', 'Réactif enregistré'),
        item: `${product?.chemicalName || container.productId} · ${container.containerId}`,
        user: userMap.get(container.createdBy) || tr('System', 'Système'),
        timestamp: container.createdAt,
        containerId: container.containerId,
      });
    });

    purchaseRequests.forEach((request) => {
      items.push({
        key: `purchase-${request.purchaseId}`,
        kind: 'request',
        title: tr('Purchase request', "Demande d'achat"),
        item: `${request.chemicalName} · ${humanizeStatus(request.status)}`,
        user: request.requestedByName,
        timestamp: request.requestedAt,
        route: 'requests',
      });
      if (request.approvedAt) {
        items.push({
          key: `purchase-approval-${request.purchaseId}`,
          kind: 'approval',
          title: tr('Purchase request approved', "Demande d'achat approuvée"),
          item: request.chemicalName,
          user: request.approvedByName || tr('Approver', 'Approbateur'),
          timestamp: request.approvedAt,
          route: 'requests',
        });
      }
    });

    disposalRequests.forEach((request) => {
      items.push({
        key: `disposal-${request.disposalId}`,
        kind: 'disposal',
        title: tr('Disposal request', "Demande d'élimination"),
        item: `${request.chemicalName} · ${humanizeStatus(request.status)}`,
        user: request.requestedByName,
        timestamp: request.requestedAt,
        route: 'requests',
      });
      if (request.approvedAt) {
        items.push({
          key: `disposal-approval-${request.disposalId}`,
          kind: 'approval',
          title: tr('Disposal request approved', "Demande d'élimination approuvée"),
          item: request.chemicalName,
          user: request.approvedByName || tr('Approver', 'Approbateur'),
          timestamp: request.approvedAt,
          route: 'requests',
        });
      }
    });

    adjustmentRequests.forEach((request) => {
      items.push({
        key: `adjustment-${request.requestId}`,
        kind: 'adjustment',
        title: tr('Stock adjustment', 'Ajustement de stock'),
        item: `${request.chemicalName} · ${humanizeStatus(request.status)}`,
        user: request.requestedByName,
        timestamp: request.requestedAt,
        route: 'requests',
      });
      if (request.approvedAt) {
        items.push({
          key: `adjustment-approval-${request.requestId}`,
          kind: 'approval',
          title: tr('Stock adjustment approved', 'Ajustement de stock approuvé'),
          item: request.chemicalName,
          user: request.approverName || tr('Approver', 'Approbateur'),
          timestamp: request.approvedAt,
          route: 'requests',
        });
      }
    });

    stockRuptureRequests.forEach((rupture) => {
      items.push({
        key: `rupture-${rupture.ruptureId}`,
        kind: 'rupture',
        title: tr('Stock rupture', 'Rupture de stock'),
        item: `${rupture.chemicalName} · ${rupture.containerId}`,
        user: rupture.reportedByName,
        timestamp: rupture.reportedAt,
        containerId: containerMap.has(rupture.containerId) ? rupture.containerId : undefined,
        route: 'requests',
      });
    });

    return items
      .filter((item) => toMillis(item.timestamp) > 0)
      .sort((a, b) => toMillis(b.timestamp) - toMillis(a.timestamp))
      .slice(0, 8);
  }, [
    adjustmentRequests,
    containerMap,
    containers,
    disposalRequests,
    productMap,
    purchaseRequests,
    stockRuptureRequests,
    transactions,
    tr,
    userMap,
  ]);

  const categoryStats = useMemo(() => {
    const counts = new Map<string, number>();
    containers.forEach((container) => {
      const product = productMap.get(container.productId);
      const category =
        product?.chemicalClassification ||
        container.chemicalClassification ||
        tr('Uncategorized', 'Non classé');
      counts.set(category, (counts.get(category) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [containers, productMap, tr]);

  const consumptionTrend = useMemo(() => {
    const monthly = new Map<string, number>();
    transactions
      .filter((tx) => tx.quantityChange < 0)
      .forEach((tx) => {
        const millis = toMillis(tx.timestamp);
        if (!millis) return;
        const date = new Date(millis);
        const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        monthly.set(key, (monthly.get(key) || 0) + Math.abs(tx.quantityChange));
      });
    return Array.from(monthly.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([key, total]) => ({
        key,
        label: new Date(`${key}-01T00:00:00`).toLocaleDateString(locale, {
          month: 'short',
        }),
        total: Math.round(total * 10) / 10,
      }));
  }, [transactions, locale]);

  const mostUsedReagents = useMemo(() => {
    const usage = new Map<string, number>();
    transactions
      .filter((tx) => tx.quantityChange < 0)
      .forEach((tx) => {
        usage.set(tx.productId, (usage.get(tx.productId) || 0) + 1);
      });
    return Array.from(usage.entries())
      .map(([productId, count]) => ({
        id: productId,
        label: productMap.get(productId)?.chemicalName || productId,
        count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [transactions, productMap]);

  const statusStats = useMemo(() => {
    const counts = new Map<string, number>();
    containers.forEach((container) => {
      counts.set(container.status, (counts.get(container.status) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([status, count]) => ({ status, count }))
      .sort((a, b) => b.count - a.count);
  }, [containers]);

  const totalWithdrawals = transactions.filter((tx) => tx.quantityChange < 0).length;
  const showCategoryChart = categoryStats.length >= 3 && containers.length >= 5;
  const showConsumptionChart = totalWithdrawals >= 3 && consumptionTrend.length >= 2;
  const showMostUsed = totalWithdrawals >= 3 && mostUsedReagents.length >= 2;
  const showStatusChart = containers.length >= 3;
  const hasAnalytics =
    showCategoryChart || showConsumptionChart || showMostUsed || showStatusChart;

  const header = (
    <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">
          {tr('Laboratory Overview', "Vue d'ensemble du laboratoire")}
        </h1>
        <p className="mt-0.5 text-xs text-slate-500">
          LCSCO – Laboratory Inventory Management System
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <UserCircle className="h-3.5 w-3.5 text-slate-400" />
            <span className="font-medium text-slate-700">{roleLabel}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
            <span>{currentDate}</span>
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" onClick={() => onNavigate('movements')}>
          <Repeat className="h-3.5 w-3.5 text-slate-600" />
          <span>{tr('Record Movement', 'Enregistrer un mouvement')}</span>
        </Button>
        <Button size="sm" variant="secondary" onClick={() => onNavigate('requests')}>
          <ClipboardList className="h-3.5 w-3.5 text-slate-600" />
          <span>{tr('New Request', 'Nouvelle demande')}</span>
        </Button>
        <Button size="sm" variant="primary" onClick={() => onNavigate('scanner')}>
          <QrCode className="h-3.5 w-3.5" />
          <span>{tr('Scan QR', 'Scanner QR')}</span>
        </Button>
      </div>
    </div>
  );

  if (dataLoading) {
    return (
      <div className="space-y-5">
        {header}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <div
              key={index}
              className="h-[92px] animate-pulse rounded-lg border border-slate-200 bg-slate-100"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="h-[360px] animate-pulse rounded-lg border border-slate-200 bg-slate-100 lg:col-span-7" />
          <div className="h-[360px] animate-pulse rounded-lg border border-slate-200 bg-slate-100 lg:col-span-5" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {header}

      {/* KPI row */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('inventory')}
          className="flex min-h-[92px] flex-col justify-between rounded-lg border border-slate-200 bg-white p-3.5 text-left transition-colors hover:border-slate-300 hover:bg-slate-50 cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500">
              {tr('Active Reagents', 'Réactifs actifs')}
            </span>
            <FlaskConical className="h-3.5 w-3.5 text-[#1B8A2A]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {containers.length}
            </span>
            <span className="truncate text-[10px] text-slate-500">
              {products.length} {tr('catalog references', 'références catalogue')}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('inventory')}
          className="flex min-h-[92px] flex-col justify-between rounded-lg border border-slate-200 bg-white p-3.5 text-left transition-colors hover:border-amber-300 hover:bg-slate-50 cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500">
              {tr('Low Stock', 'Stock faible')}
            </span>
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-amber-700">
              {lowOrNearlyEmpty.length}
            </span>
            <span className="truncate text-[10px] text-slate-500">
              {activeRuptures.length} {tr('rupture reports', 'ruptures signalées')}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('inventory')}
          className="flex min-h-[92px] flex-col justify-between rounded-lg border border-slate-200 bg-white p-3.5 text-left transition-colors hover:border-rose-300 hover:bg-slate-50 cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500">
              {tr('Expiration Alerts', "Alertes d'expiration")}
            </span>
            <Clock3
              className={`h-3.5 w-3.5 ${
                expiredContainers.length > 0 ? 'text-rose-600' : 'text-orange-600'
              }`}
            />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`font-mono text-2xl font-semibold tabular-nums ${
                expiredContainers.length > 0 ? 'text-rose-700' : 'text-orange-700'
              }`}
            >
              {expiredOrExpiring.length}
            </span>
            <span className="truncate text-[10px] text-slate-500">
              {expiredContainers.length > 0
                ? `${expiredContainers.length} ${tr('expired', 'expirés')}`
                : tr('within 6 months', 'sous 6 mois')}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('requests')}
          className="flex min-h-[92px] flex-col justify-between rounded-lg border border-slate-200 bg-white p-3.5 text-left transition-colors hover:border-[#1B8A2A] hover:bg-slate-50 cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500">
              {isPhdStudent
                ? tr('My Open Requests', 'Mes demandes ouvertes')
                : tr('Pending Approvals', 'Approbations en attente')}
            </span>
            <ClipboardList className="h-3.5 w-3.5 text-[#1B8A2A]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-[#1B8A2A]">
              {totalPendingRequests}
            </span>
            <span className="inline-flex items-center gap-0.5 truncate text-[10px] font-medium text-[#1B8A2A]">
              {tr('Review', 'Consulter')}
              <ArrowRight className="h-3 w-3" />
            </span>
          </div>
        </button>
      </div>

      {/* Main two-column area */}
      <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
        {/* Needs attention */}
        <section className="flex h-full flex-col rounded-lg border border-slate-200 bg-white lg:col-span-7">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {tr('Needs Attention', 'À traiter en priorité')}
              </h2>
              <p className="mt-0.5 text-[10px] text-slate-500">
                {tr(
                  'Critical stock, expiry and pending disposal issues',
                  'Ruptures, expirations et éliminations en attente'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('requests')}
              className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[#1B8A2A] hover:underline cursor-pointer"
            >
              <span>{tr('View all', 'Tout voir')}</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          <div className="flex-1 divide-y divide-slate-100">
            {alerts.length === 0 ? (
              <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-2 p-6 text-center text-slate-500">
                <CheckCircle2 className="h-7 w-7 text-emerald-500" />
                <p className="text-xs font-medium text-slate-700">
                  {tr('No urgent inventory issues', "Aucun problème d'inventaire urgent")}
                </p>
                <p className="max-w-xs text-[11px]">
                  {tr(
                    'Stock levels, expiry dates and requests are currently healthy.',
                    'Les stocks, les dates d’expiration et les demandes sont actuellement sains.'
                  )}
                </p>
              </div>
            ) : (
              alerts.map((alert) => {
                const styles = SEVERITY_STYLES[alert.severity];
                const Icon =
                  alert.severity === 'critical'
                    ? AlertTriangle
                    : alert.reason.includes(tr('Disposal', 'élimination'))
                    ? Trash2
                    : Clock3;
                return (
                  <button
                    key={alert.key}
                    type="button"
                    onClick={() => {
                      if (alert.containerId) onSelectContainer(alert.containerId);
                      else onNavigate(alert.route || 'requests');
                    }}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 cursor-pointer"
                  >
                    <span
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${styles.icon}`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="truncate text-xs font-semibold text-slate-900">
                          {alert.title}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {alert.identifier}
                        </span>
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <FlaskConical className="h-3 w-3" />
                          {alert.quantity || '—'}
                        </span>
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapIcon className="h-3 w-3" />
                          {alert.location || '—'}
                        </span>
                      </span>
                    </span>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-semibold ${styles.badge}`}
                    >
                      {alert.reason}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Recent activity */}
        <section className="flex h-full flex-col rounded-lg border border-slate-200 bg-white lg:col-span-5">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {tr('Recent Laboratory Activity', 'Activité récente du laboratoire')}
              </h2>
              <p className="mt-0.5 text-[10px] text-slate-500">
                {tr(
                  'Movements, requests, approvals and registrations',
                  'Mouvements, demandes, approbations et enregistrements'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[#1B8A2A] hover:underline cursor-pointer"
            >
              <span>{tr('Full history', 'Tout l’historique')}</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          <div className="flex-1 divide-y divide-slate-100">
            {activities.length === 0 ? (
              <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-2 p-6 text-center text-slate-500">
                <Repeat className="h-7 w-7 text-slate-300" />
                <p className="text-xs font-medium text-slate-700">
                  {tr('No activity recorded yet', 'Aucune activité enregistrée')}
                </p>
                <p className="max-w-xs text-[11px]">
                  {tr(
                    'Stock movements and requests will appear here as the laboratory works.',
                    'Les mouvements de stock et les demandes apparaîtront ici.'
                  )}
                </p>
              </div>
            ) : (
              activities.map((activity) => {
                const style = ACTIVITY_STYLES[activity.kind];
                return (
                  <button
                    key={activity.key}
                    type="button"
                    onClick={() => {
                      if (activity.containerId) onSelectContainer(activity.containerId);
                      else onNavigate(activity.route || 'requests');
                    }}
                    className="flex w-full items-start gap-2.5 px-4 py-2.5 text-left transition-colors hover:bg-slate-50 cursor-pointer"
                  >
                    <span
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${style.tone}`}
                    >
                      {style.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11px] font-semibold text-slate-800">
                        {activity.title}
                      </span>
                      <span className="mt-0.5 block truncate text-[10px] text-slate-500">
                        {activity.item}
                      </span>
                      <span className="mt-0.5 flex items-center justify-between gap-2 text-[9px] text-slate-400">
                        <span className="truncate">{activity.user}</span>
                        <span className="shrink-0 font-mono">
                          {new Date(toMillis(activity.timestamp)).toLocaleString(locale, {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Quick access */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            {tr('Quick Access', 'Accès rapide')}
          </h2>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
          {[
            {
              label: tr('Reagents Database', 'Base de réactifs'),
              hint: `${containers.length} ${tr('items', 'articles')}`,
              icon: FlaskConical,
              target: 'inventory',
            },
            {
              label: tr('Laboratory 2D Plan', 'Plan 2D du laboratoire'),
              hint: tr('Cabinets & storage', 'Armoires & stockage'),
              icon: MapIcon,
              target: 'floorplan',
            },
            {
              label: tr('Stock Movements', 'Mouvements de stock'),
              hint: `${transactions.length} ${tr('records', 'enregistrements')}`,
              icon: Repeat,
              target: 'movements',
            },
            {
              label: tr('Requests & Approvals', 'Demandes & approbations'),
              hint: `${totalPendingRequests} ${tr('pending', 'en attente')}`,
              icon: ClipboardList,
              target: 'requests',
            },
            {
              label: tr('QR Scanner', 'Scanner QR'),
              hint: tr('Locate a reagent', 'Localiser un réactif'),
              icon: QrCode,
              target: 'scanner',
            },
            {
              label: tr('Inventory Reports', 'Rapports d’inventaire'),
              hint: tr('History & audit', 'Historique & audit'),
              icon: FileBarChart,
              target: 'history',
            },
          ].map((link) => {
            const Icon = link.icon;
            return (
              <button
                key={link.target}
                type="button"
                onClick={() => onNavigate(link.target)}
                className="flex h-full min-h-[70px] items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-3 text-left transition-colors hover:border-slate-300 hover:bg-slate-50 cursor-pointer"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-emerald-50 text-[#1B8A2A]">
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[11px] font-semibold leading-tight text-slate-800">
                    {link.label}
                  </span>
                  <span className="mt-0.5 block truncate text-[9px] text-slate-500">
                    {link.hint}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Analytics */}
      <section>
        <div className="mb-2 flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-slate-400" />
          <h2 className="text-sm font-semibold text-slate-900">
            {tr('Inventory Analytics', "Analyse de l'inventaire")}
          </h2>
        </div>

        {!hasAnalytics ? (
          <div className="rounded-lg border border-dashed border-slate-200 bg-white p-6 text-center text-[11px] text-slate-500">
            {tr(
              'Analytics will appear when enough inventory and movement data has been recorded.',
              'Les analyses apparaîtront lorsque suffisamment de données d’inventaire et de mouvements seront enregistrées.'
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            {showCategoryChart && (
              <div className="flex min-h-[180px] flex-col rounded-lg border border-slate-200 bg-white p-3.5">
                <h3 className="text-[11px] font-semibold text-slate-800">
                  {tr('Stock by Category', 'Stock par catégorie')}
                </h3>
                <div className="mt-3 flex-1 space-y-2">
                  {categoryStats.map((category) => {
                    const max = categoryStats[0]?.count || 1;
                    return (
                      <div key={category.label}>
                        <div className="mb-0.5 flex items-center justify-between gap-2 text-[9px]">
                          <span className="truncate text-slate-600">{category.label}</span>
                          <span className="font-mono text-slate-500">{category.count}</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-[#1B8A2A]"
                            style={{ width: `${Math.max(4, (category.count / max) * 100)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {showConsumptionChart && (
              <div className="flex min-h-[180px] flex-col rounded-lg border border-slate-200 bg-white p-3.5">
                <h3 className="text-[11px] font-semibold text-slate-800">
                  {tr('Consumption Trend', 'Tendance de consommation')}
                </h3>
                <div className="mt-3 flex flex-1 items-end justify-between gap-1.5">
                  {consumptionTrend.map((month) => {
                    const max = Math.max(...consumptionTrend.map((entry) => entry.total), 1);
                    return (
                      <div key={month.key} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                        <span className="font-mono text-[8px] text-slate-500">{month.total}</span>
                        <div
                          className="w-full rounded-t bg-teal-600"
                          style={{ height: `${Math.max(6, (month.total / max) * 88)}px` }}
                        />
                        <span className="text-[8px] capitalize text-slate-400">{month.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {showMostUsed && (
              <div className="flex min-h-[180px] flex-col rounded-lg border border-slate-200 bg-white p-3.5">
                <h3 className="text-[11px] font-semibold text-slate-800">
                  {tr('Most Used Reagents', 'Réactifs les plus utilisés')}
                </h3>
                <div className="mt-3 flex-1 space-y-2">
                  {mostUsedReagents.map((reagent) => {
                    const max = mostUsedReagents[0]?.count || 1;
                    return (
                      <div key={reagent.id}>
                        <div className="mb-0.5 flex items-center justify-between gap-2 text-[9px]">
                          <span className="truncate text-slate-600">{reagent.label}</span>
                          <span className="font-mono text-slate-500">{reagent.count}</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-amber-500"
                            style={{ width: `${Math.max(4, (reagent.count / max) * 100)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {showStatusChart && (
              <div className="flex min-h-[180px] flex-col rounded-lg border border-slate-200 bg-white p-3.5">
                <h3 className="text-[11px] font-semibold text-slate-800">
                  {tr('Stock Status', 'Statut du stock')}
                </h3>
                <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-slate-100">
                  {statusStats.map((entry) => (
                    <div
                      key={entry.status}
                      className={`${STATUS_COLORS[entry.status] || 'bg-slate-400'} h-full`}
                      style={{ width: `${(entry.count / containers.length) * 100}%` }}
                      title={`${humanizeStatus(entry.status)}: ${entry.count}`}
                    />
                  ))}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-x-2 gap-y-1.5">
                  {statusStats.map((entry) => (
                    <div key={entry.status} className="flex min-w-0 items-center gap-1.5 text-[9px]">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          STATUS_COLORS[entry.status] || 'bg-slate-400'
                        }`}
                      />
                      <span className="truncate text-slate-500">
                        {humanizeStatus(entry.status)}
                      </span>
                      <span className="ml-auto font-mono text-slate-600">{entry.count}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
