/**
 * Types de base de données générés depuis Supabase à l'étape des migrations.
 * Fichier d'attente pour le socle technique (Étape 1).
 */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: Record<string, never>;
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
  };
}
