import type { PropsWithChildren } from 'react';
import { useSQLiteContext } from 'expo-sqlite';
import { AppState } from 'react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { createCompra, deleteCompra, listCompras, setInstallmentManuallyPaid, updateCompra } from '../database/repositories/comprasRepository';
import type { CompraMSI, NuevaCompraMSI } from '../features/compras/types';

type AppContextValue = {
  compras: CompraMSI[];
  isLoading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  add: (input: NuevaCompraMSI) => Promise<void>;
  update: (id: number, input: NuevaCompraMSI) => Promise<void>;
  remove: (id: number) => Promise<void>;
  setInstallmentPaid: (transactionId: number, installmentNumber: number, paid: boolean) => Promise<void>;
};

import { createContext, useContext } from 'react';

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: PropsWithChildren) {
  const database = useSQLiteContext();
  const [compras, setCompras] = useState<CompraMSI[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      setCompras(await listCompras(database, true));
    } catch {
      setError('No se pudieron cargar las compras.');
    } finally {
      setIsLoading(false);
    }
  }, [database]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  const add = useCallback(async (input: NuevaCompraMSI) => {
    await createCompra(database, input);
    await refresh();
  }, [database, refresh]);

  const update = useCallback(async (id: number, input: NuevaCompraMSI) => {
    await updateCompra(database, id, input);
    await refresh();
  }, [database, refresh]);

  const remove = useCallback(async (id: number) => {
    await deleteCompra(database, id);
    await refresh();
  }, [database, refresh]);

  const setInstallmentPaid = useCallback(async (transactionId: number, installmentNumber: number, paid: boolean) => {
    await setInstallmentManuallyPaid(database, transactionId, installmentNumber, paid);
    await refresh();
  }, [database, refresh]);

  const value = useMemo(
    () => ({ compras, isLoading, error, refresh, add, update, remove, setInstallmentPaid }),
    [compras, isLoading, error, refresh, add, update, remove, setInstallmentPaid]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useAppContext debe usarse dentro de AppProvider.');
  }
  return context;
}
