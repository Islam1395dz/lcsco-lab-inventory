import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  INITIAL_DEMO_CONTAINERS,
  INITIAL_DEMO_PRODUCTS,
} from '../data/demoInventoryData';
import {
  ChemicalUnit,
  ContainerStatus,
  TransactionType,
  UserRole,
  UserStatus,
  type InventoryTransaction,
  type UserProfile,
} from '../types/inventory';

const contextState = vi.hoisted(() => ({ value: null as any }));

vi.mock('../context/AuthContext', () => ({
  useInventoryContext: () => contextState.value,
}));

vi.mock('../context/LanguageContext', () => ({
  useLanguage: () => ({ language: 'en', tr: (en: string) => en }),
}));

import { DashboardView } from '../components/DashboardView';

const profile: UserProfile = {
  uid: 'test-admin',
  fullName: 'Test Director',
  email: 'director@lcsco.dz',
  role: UserRole.ADMIN,
  laboratoryIds: ['LCSCO'],
  status: UserStatus.ACTIVE,
  createdAt: '2026-01-01T00:00:00Z',
  lastLogin: '2026-01-01T00:00:00Z',
};

const withdrawals: InventoryTransaction[] = INITIAL_DEMO_CONTAINERS.slice(0, 3).map(
  (container, index) => ({
    transactionId: `TX-TEST-${index}`,
    type: TransactionType.WITHDRAWAL,
    timestamp: new Date(Date.now() - index * 35 * 24 * 3600 * 1000).toISOString(),
    userId: profile.uid,
    userName: profile.fullName,
    laboratoryId: container.laboratoryId,
    containerId: container.containerId,
    productId: container.productId,
    quantityChange: -5,
    quantityBefore: 25,
    quantityAfter: 20,
    unit: ChemicalUnit.GRAM,
    oldLocation: container.location.code,
    newLocation: container.location.code,
    oldStatus: ContainerStatus.NORMAL,
    newStatus: ContainerStatus.NORMAL,
    reason: 'Test consumption',
  })
);

describe('DashboardView', () => {
  beforeEach(() => {
    contextState.value = {
      profile,
      containers: INITIAL_DEMO_CONTAINERS,
      products: INITIAL_DEMO_PRODUCTS,
      transactions: withdrawals,
      adjustmentRequests: [],
      disposalRequests: [],
      purchaseRequests: [],
      stockRuptureRequests: [],
      allUsers: [profile],
      dataLoading: false,
      isTechnician: false,
      isPhdStudent: false,
    };
  });

  it('renders the compact dashboard with real data sections', () => {
    const markup = renderToStaticMarkup(
      <DashboardView onSelectContainer={() => {}} onNavigate={() => {}} />
    );

    expect(markup).toContain('Laboratory Overview');
    expect(markup).toContain('Active Reagents');
    expect(markup).toContain('Low Stock');
    expect(markup).toContain('Expiration Alerts');
    expect(markup).toContain('Pending Approvals');
    expect(markup).toContain('Needs Attention');
    expect(markup).toContain('Recent Laboratory Activity');
    expect(markup).toContain('Quick Access');
    expect(markup).toContain('Inventory Analytics');
    expect(markup).toContain('Test Director');
  });

  it('shows skeleton loading instead of fabricated metrics', () => {
    contextState.value = { ...contextState.value, dataLoading: true };
    const markup = renderToStaticMarkup(
      <DashboardView onSelectContainer={() => {}} onNavigate={() => {}} />
    );
    expect(markup).toContain('animate-pulse');
    expect(markup).not.toContain('Active Reagents');
  });
});
