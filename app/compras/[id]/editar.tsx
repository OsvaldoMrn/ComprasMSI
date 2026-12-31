import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';

import { CompraForm } from '../../../src/components/compras/CompraForm';
import { getCompraById } from '../../../src/database/repositories/comprasRepository';
import { useComprasMSI } from '../../../src/features/compras/hooks';
import type { CompraMSI } from '../../../src/features/compras/types';

export default function EditarCompraScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const database = useSQLiteContext();
  const { update } = useComprasMSI();
  const [compra, setCompra] = useState<CompraMSI | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isCurrent = true;
    void getCompraById(database, Number(id)).then((purchase) => {
      if (isCurrent) {
        setCompra(purchase);
        setIsLoading(false);
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [database, id]);

  if (isLoading) return <ActivityIndicator style={{ flex: 1 }} />;
  if (!compra) return <Redirect href="/" />;

  return (
    <>
      <Stack.Screen options={{ title: 'Editar compra' }} />
      <CompraForm
        initialValue={compra}
        submitLabel="Guardar cambios"
        onSubmit={async (value) => {
          await update(compra.id, value);
          router.back();
        }}
      />
    </>
  );
}