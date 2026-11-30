/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { StaffLoginGate } from './components/StaffLoginGate';
import { RestaurantProvider } from './context/RestaurantContext';
import { AdminPanel } from './pages/admin/AdminPanel';
import { CartCheckoutView } from './pages/customer/CartCheckoutView';
import { CustomerHomeView } from './pages/customer/CustomerHomeView';
import { CustomerLayout, CustomerTab } from './pages/customer/CustomerLayout';
import { CustomerOrdersView } from './pages/customer/CustomerOrdersView';
import { MenuCatalogView } from './pages/customer/MenuCatalogView';
import { KitchenPanel } from './pages/kitchen/KitchenPanel';

type PortalMode = 'customer' | 'admin' | 'kitchen';

function parseRoute(
  pathname = window.location.pathname,
  hash = window.location.hash,
  search = window.location.search
): { portal: PortalMode; customerTab: CustomerTab } {
  const params = new URLSearchParams(search);
  const portalParam = (params.get('portal') || '').toLowerCase();
  const tabParam = (params.get('tab') || '').toLowerCase();
  const cleanHash = hash.replace(/^#/, '').toLowerCase();
  const cleanPath = pathname.toLowerCase();

  const target = cleanHash || cleanPath;

  if (
    portalParam === 'kitchen' ||
    params.has('kitchen') ||
    target.startsWith('/kitchen') ||
    target === 'kitchen' ||
    target.startsWith('/admin/kitchen') ||
    target === 'admin/kitchen'
  ) {
    return { portal: 'kitchen', customerTab: 'home' };
  }
  if (
    portalParam === 'admin' ||
    params.has('admin') ||
    target.startsWith('/admin') ||
    target === 'admin'
  ) {
    return { portal: 'admin', customerTab: 'home' };
  }

  if (tabParam === 'menu' || target.startsWith('/menu') || target === 'menu') {
    return { portal: 'customer', customerTab: 'menu' };
  }
  if (tabParam === 'cart' || target.startsWith('/cart') || target === 'cart') {
    return { portal: 'customer', customerTab: 'cart' };
  }
  if (tabParam === 'orders' || target.startsWith('/orders') || target === 'orders') {
    return { portal: 'customer', customerTab: 'orders' };
  }
  return { portal: 'customer', customerTab: 'home' };
}

function getCleanCustomerSearch(): string {
  const params = new URLSearchParams(window.location.search);
  params.delete('portal');
  params.delete('admin');
  params.delete('kitchen');
  params.delete('tab');
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

function AppRouter() {
  const initial = parseRoute();
  const [portal, setPortal] = useState<PortalMode>(initial.portal);
  const [customerTab, setCustomerTab] = useState<CustomerTab>(initial.customerTab);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  useEffect(() => {
    const syncFromLocation = () => {
      const next = parseRoute();
      setPortal(next.portal);
      setCustomerTab(next.customerTab);
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, []);

  const navigateCustomer = useCallback((tab: CustomerTab) => {
    setPortal('customer');
    setCustomerTab(tab);
    const search = getCleanCustomerSearch();
    const url = tab === 'home' ? `/${search}` : `/${search}#/${tab}`;
    window.history.pushState({}, '', url);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const navigatePortal = useCallback((path: '/' | '/admin' | '/kitchen') => {
    const url = path === '/' ? '/' : `/#${path}`;
    window.history.pushState({}, '', url);
    const next = parseRoute('/', path === '/' ? '' : `#${path}`, '');
    setPortal(next.portal);
    setCustomerTab(next.customerTab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (portal === 'admin') {
    return (
      <StaffLoginGate
        portalName="Admin Panel"
        requiredRoles={['admin']}
        onExitToCustomer={() => navigatePortal('/')}
      >
        <AdminPanel
          onOpenKitchen={() => navigatePortal('/kitchen')}
          onExitCustomer={() => navigatePortal('/')}
        />
      </StaffLoginGate>
    );
  }

  if (portal === 'kitchen') {
    return (
      <StaffLoginGate
        portalName="Kitchen Display System"
        requiredRoles={['admin', 'kitchen']}
        onExitToCustomer={() => navigatePortal('/')}
      >
        <KitchenPanel
          onOpenAdmin={() => navigatePortal('/admin')}
          onExitCustomer={() => navigatePortal('/')}
        />
      </StaffLoginGate>
    );
  }

  return (
    <CustomerLayout
      activeTab={customerTab}
      onNavigate={navigateCustomer}
      onOpenPortal={navigatePortal}
    >
      {customerTab === 'home' && (
        <CustomerHomeView
          onNavigate={navigateCustomer}
          onSelectCategory={(catId) => setSelectedCategory(catId)}
        />
      )}
      {customerTab === 'menu' && (
        <MenuCatalogView
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
        />
      )}
      {customerTab === 'cart' && <CartCheckoutView onNavigate={navigateCustomer} />}
      {customerTab === 'orders' && <CustomerOrdersView onNavigate={navigateCustomer} />}
    </CustomerLayout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <RestaurantProvider>
        <AppRouter />
      </RestaurantProvider>
    </ErrorBoundary>
  );
}
