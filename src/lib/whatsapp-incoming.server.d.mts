import type { Json } from "@/integrations/supabase/types";
export function applyWhatsAppEvents(crm: Json, payload: unknown, receivedAt: string): {changed: boolean; count: number; state: Json};
