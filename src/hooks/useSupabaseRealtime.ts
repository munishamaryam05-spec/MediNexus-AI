import { useEffect } from 'react';
import { DATA_MODE, supabase } from '@/integrations/supabase/client';

/**
 * Subscribes to live Supabase Realtime changes on batches, transfers,
 * notifications, and inventory alerts when running in live `supabase` mode.
 */
export function useSupabaseRealtime(onChange: () => void, enabled = true): void {
  useEffect(() => {
    if (!enabled || DATA_MODE !== 'supabase' || !supabase) return;

    const channel = supabase
      .channel('medinexus-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'medicine_batches' }, onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transfer_requests' }, onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notification_recipients' }, onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'inventory_alerts' }, onChange)
      .subscribe();

    return () => {
      supabase?.removeChannel(channel);
    };
  }, [onChange, enabled]);
}
