import type { UserRole } from "@/lib/auth/roles";

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type AccountStatus =
  | "pending_review"
  | "approved"
  | "rejected"
  | "suspended";

export type KycDocKind = "id_front" | "id_back" | "selfie";
export type ApplicationStatus = "pending_review" | "approved" | "rejected";
export type LegalDocType = "cgu" | "privacy_policy";
export type LegalDocStatus = "draft" | "published";
export type PlanCode = "standard" | "pro" | "pro_max";
export type SubscriptionStatus =
  | "pending_initial_payment"
  | "active"
  | "grace_period"
  | "past_due_locked"
  | "canceled";
export type PaymentChannel = "manual_local" | "stripe_optional";
export type PaymentProvider =
  | "airtel_money"
  | "moov_money"
  | "bank_transfer"
  | "cash_agency"
  | "stripe";
export type SubscriptionPaymentStatus =
  | "pending_verification"
  | "confirmed"
  | "failed"
  | "rejected";
export type SubscriptionActivationSource =
  | "local_payment_verified"
  | "stripe_server_webhook";
export type OrderStatus =
  | "new"
  | "pending_confirmation"
  | "confirmed"
  | "preparing"
  | "ready_for_pickup"
  | "picked_up"
  | "in_transit"
  | "delivered"
  | "delivery_failed"
  | "returned_to_warehouse"
  | "returned_to_merchant"
  | "canceled"
  | "refunded";

export type ConfirmationMode = "merchant" | "closer";
export type OrderSource = "manual" | "shopify" | "youcan" | "wix" | "adafriq";
export type CourierFeeStatus =
  | "awaiting_proposal"
  | "awaiting_approval"
  | "approved"
  | "rejected";
export type DeliveryFeeAction =
  | "proposed"
  | "counter_proposed"
  | "approved"
  | "rejected";
export type CollectionMethod =
  | "cash"
  | "airtel_money"
  | "moov_money"
  | "prepaid";
export type ProofType =
  | "pickup"
  | "delivered"
  | "delivery_failed"
  | "returned";
export type ReconciliationStatus = "matched" | "variance_open" | "resolved";
export type PayoutStatus = "requested" | "approved" | "paid" | "rejected";
export type LedgerAccountType =
  | "platform_subscription_revenue"
  | "platform_confirmation_revenue"
  | "platform_delivery_margin"
  | "platform_cash_clearing"
  | "warehouse_operating_revenue"
  | "closer_payable"
  | "courier_fee_payable"
  | "courier_cash_custody"
  | "merchant_payable"
  | "dispute_suspense";
export type LedgerEventType =
  | "subscription_confirmed"
  | "order_confirmed_closer"
  | "order_confirmed_merchant"
  | "packaging_charged"
  | "cod_collected"
  | "delivery_fee_accrued"
  | "failed_delivery_fee"
  | "courier_cash_deposited"
  | "payout_executed"
  | "refund_adjustment"
  | "dispute_transfer"
  | "reversal";
export type DisputeType =
  | "cash_shortage"
  | "cash_surplus"
  | "damaged_goods"
  | "customer_refund"
  | "fee_dispute";
export type DisputeStatus = "open" | "under_review" | "resolved";
export type InventoryMovementType =
  | "inbound_receipt"
  | "reservation"
  | "preparation_pack"
  | "outbound_dispatch"
  | "return_restock"
  | "damaged_writeoff"
  | "adjustment";
export type WarehouseIncidentType =
  | "damaged_product"
  | "missing_item"
  | "packaging_issue"
  | "return_anomaly";
export type IncidentStatus = "open" | "resolved";
export type IntegrationProvider = "shopify" | "youcan" | "wix" | "adafriq";
export type IntegrationStatus = "disconnected" | "connected" | "error" | "paused";
export type WebhookEventStatus =
  | "received"
  | "imported"
  | "duplicate_ignored"
  | "ignored"
  | "failed";

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      accounting_rules: {
        Row: {
          closer_share_xaf: number
          confirmation_fee_total_xaf: number
          created_at: string
          created_by: string
          effective_from: string
          effective_until: string | null
          failed_delivery_courier_pct: number | null
          id: string
          max_courier_cash_holding_xaf: number | null
          platform_confirmation_share_xaf: number
          rule_name: string
          warehouse_share_xaf: number
        }
        ComputedFields: never
        Insert: {
          closer_share_xaf: number
          confirmation_fee_total_xaf: number
          created_at?: string
          created_by: string
          effective_from?: string
          effective_until?: string | null
          failed_delivery_courier_pct?: number | null
          id?: string
          max_courier_cash_holding_xaf?: number | null
          platform_confirmation_share_xaf: number
          rule_name: string
          warehouse_share_xaf: number
        }
        Update: {
          closer_share_xaf?: number
          confirmation_fee_total_xaf?: number
          created_at?: string
          created_by?: string
          effective_from?: string
          effective_until?: string | null
          failed_delivery_courier_pct?: number | null
          id?: string
          max_courier_cash_holding_xaf?: number | null
          platform_confirmation_share_xaf?: number
          rule_name?: string
          warehouse_share_xaf?: number
        }
        Relationships: [
          {
            foreignKeyName: "accounting_rules_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_permissions: {
        Row: {
          admin_id: string
          can_approve_courier_fees: boolean
          can_dispatch: boolean
          can_manage_warehouse: boolean
          can_manage_zones: boolean
          can_reconcile_cash: boolean
          can_review_kyc: boolean
          can_verify_local_payments: boolean
          can_view_delivery_proofs: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          admin_id: string
          can_approve_courier_fees?: boolean
          can_dispatch?: boolean
          can_manage_warehouse?: boolean
          can_manage_zones?: boolean
          can_reconcile_cash?: boolean
          can_review_kyc?: boolean
          can_verify_local_payments?: boolean
          can_view_delivery_proofs?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          admin_id?: string
          can_approve_courier_fees?: boolean
          can_dispatch?: boolean
          can_manage_warehouse?: boolean
          can_manage_zones?: boolean
          can_reconcile_cash?: boolean
          can_review_kyc?: boolean
          can_verify_local_payments?: boolean
          can_view_delivery_proofs?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "admin_permissions_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_permissions_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          actor_role: Database["public"]["Enums"]["user_role"] | null
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          metadata: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_role?: Database["public"]["Enums"]["user_role"] | null
          created_at?: string
          entity_id: string
          entity_type: string
          id?: string
          metadata?: NonNullable<Json>
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_role?: Database["public"]["Enums"]["user_role"] | null
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: string
          metadata?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_reconciliations: {
        Row: {
          courier_id: string
          created_at: string
          declared_cash_xaf: number
          expected_cash_xaf: number
          id: string
          ledger_transaction_id: string | null
          notes: string | null
          received_cash_xaf: number
          status: Database["public"]["Enums"]["reconciliation_status"]
          variance_xaf: number | null
          verified_by: string
        }
        ComputedFields: never
        Insert: {
          courier_id: string
          created_at?: string
          declared_cash_xaf: number
          expected_cash_xaf: number
          id?: string
          ledger_transaction_id?: string | null
          notes?: string | null
          received_cash_xaf: number
          status: Database["public"]["Enums"]["reconciliation_status"]
          variance_xaf?: never
          verified_by: string
        }
        Update: {
          courier_id?: string
          created_at?: string
          declared_cash_xaf?: number
          expected_cash_xaf?: number
          id?: string
          ledger_transaction_id?: string | null
          notes?: string | null
          received_cash_xaf?: number
          status?: Database["public"]["Enums"]["reconciliation_status"]
          variance_xaf?: never
          verified_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "cash_reconciliations_courier_id_fkey"
            columns: ["courier_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_reconciliations_ledger_transaction_id_fkey"
            columns: ["ledger_transaction_id"]
            isOneToOne: false
            referencedRelation: "ledger_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_reconciliations_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      deliveries: {
        Row: {
          approved_fee_xaf: number | null
          assigned_by: string
          cash_collected_xaf: number
          collection_method:
            | Database["public"]["Enums"]["collection_method"]
            | null
          courier_id: string
          created_at: string
          delivered_at: string | null
          failed_reason: string | null
          fee_decided_at: string | null
          fee_decided_by: string | null
          fee_decision_note: string | null
          fee_status: Database["public"]["Enums"]["courier_fee_status"]
          handover_by: string | null
          id: string
          order_id: string
          pickup_at: string | null
          proposed_fee_xaf: number | null
          reconciliation_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_fee_xaf?: number | null
          assigned_by: string
          cash_collected_xaf?: number
          collection_method?:
            | Database["public"]["Enums"]["collection_method"]
            | null
          courier_id: string
          created_at?: string
          delivered_at?: string | null
          failed_reason?: string | null
          fee_decided_at?: string | null
          fee_decided_by?: string | null
          fee_decision_note?: string | null
          fee_status?: Database["public"]["Enums"]["courier_fee_status"]
          handover_by?: string | null
          id?: string
          order_id: string
          pickup_at?: string | null
          proposed_fee_xaf?: number | null
          reconciliation_id?: string | null
          updated_at?: string
        }
        Update: {
          approved_fee_xaf?: number | null
          assigned_by?: string
          cash_collected_xaf?: number
          collection_method?:
            | Database["public"]["Enums"]["collection_method"]
            | null
          courier_id?: string
          created_at?: string
          delivered_at?: string | null
          failed_reason?: string | null
          fee_decided_at?: string | null
          fee_decided_by?: string | null
          fee_decision_note?: string | null
          fee_status?: Database["public"]["Enums"]["courier_fee_status"]
          handover_by?: string | null
          id?: string
          order_id?: string
          pickup_at?: string | null
          proposed_fee_xaf?: number | null
          reconciliation_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "deliveries_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deliveries_courier_id_fkey"
            columns: ["courier_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deliveries_fee_decided_by_fkey"
            columns: ["fee_decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deliveries_handover_by_fkey"
            columns: ["handover_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deliveries_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deliveries_reconciliation_id_fkey"
            columns: ["reconciliation_id"]
            isOneToOne: false
            referencedRelation: "cash_reconciliations"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_events: {
        Row: {
          actor_id: string | null
          created_at: string
          id: string
          note: string | null
          order_id: string
          status: Database["public"]["Enums"]["order_status"]
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          order_id: string
          status: Database["public"]["Enums"]["order_status"]
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          order_id?: string
          status?: Database["public"]["Enums"]["order_status"]
        }
        Relationships: [
          {
            foreignKeyName: "delivery_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_fee_history: {
        Row: {
          action: Database["public"]["Enums"]["delivery_fee_action"]
          actor_id: string
          actor_role: Database["public"]["Enums"]["user_role"]
          amount_xaf: number
          created_at: string
          delivery_id: string
          id: string
          note: string | null
        }
        ComputedFields: never
        Insert: {
          action: Database["public"]["Enums"]["delivery_fee_action"]
          actor_id: string
          actor_role: Database["public"]["Enums"]["user_role"]
          amount_xaf: number
          created_at?: string
          delivery_id: string
          id?: string
          note?: string | null
        }
        Update: {
          action?: Database["public"]["Enums"]["delivery_fee_action"]
          actor_id?: string
          actor_role?: Database["public"]["Enums"]["user_role"]
          amount_xaf?: number
          created_at?: string
          delivery_id?: string
          id?: string
          note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "delivery_fee_history_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_fee_history_delivery_id_fkey"
            columns: ["delivery_id"]
            isOneToOne: false
            referencedRelation: "deliveries"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_proofs: {
        Row: {
          created_at: string
          delivery_id: string
          id: string
          order_id: string
          proof_type: Database["public"]["Enums"]["proof_type"]
          storage_path: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delivery_id: string
          id?: string
          order_id: string
          proof_type: Database["public"]["Enums"]["proof_type"]
          storage_path: string
          uploaded_by: string
        }
        Update: {
          created_at?: string
          delivery_id?: string
          id?: string
          order_id?: string
          proof_type?: Database["public"]["Enums"]["proof_type"]
          storage_path?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_proofs_delivery_id_fkey"
            columns: ["delivery_id"]
            isOneToOne: false
            referencedRelation: "deliveries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_proofs_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_proofs_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      disputes: {
        Row: {
          created_at: string
          delivery_id: string | null
          dispute_type: Database["public"]["Enums"]["dispute_type"]
          disputed_amount_xaf: number
          id: string
          opened_by: string
          order_id: string | null
          reconciliation_id: string | null
          resolution_note: string | null
          resolution_transaction_id: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: Database["public"]["Enums"]["dispute_status"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delivery_id?: string | null
          dispute_type: Database["public"]["Enums"]["dispute_type"]
          disputed_amount_xaf: number
          id?: string
          opened_by: string
          order_id?: string | null
          reconciliation_id?: string | null
          resolution_note?: string | null
          resolution_transaction_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["dispute_status"]
        }
        Update: {
          created_at?: string
          delivery_id?: string | null
          dispute_type?: Database["public"]["Enums"]["dispute_type"]
          disputed_amount_xaf?: number
          id?: string
          opened_by?: string
          order_id?: string | null
          reconciliation_id?: string | null
          resolution_note?: string | null
          resolution_transaction_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["dispute_status"]
        }
        Relationships: [
          {
            foreignKeyName: "disputes_delivery_id_fkey"
            columns: ["delivery_id"]
            isOneToOne: false
            referencedRelation: "deliveries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disputes_opened_by_fkey"
            columns: ["opened_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disputes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disputes_reconciliation_id_fkey"
            columns: ["reconciliation_id"]
            isOneToOne: false
            referencedRelation: "cash_reconciliations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disputes_resolution_transaction_id_fkey"
            columns: ["resolution_transaction_id"]
            isOneToOne: false
            referencedRelation: "ledger_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disputes_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      geo_zones: {
        Row: {
          city: string
          created_at: string
          created_by: string | null
          district: string
          id: string
          is_active: boolean
          region: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          city: string
          created_at?: string
          created_by?: string | null
          district: string
          id?: string
          is_active?: boolean
          region: string
          updated_at?: string
        }
        Update: {
          city?: string
          created_at?: string
          created_by?: string | null
          district?: string
          id?: string
          is_active?: boolean
          region?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "geo_zones_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_webhook_events: {
        Row: {
          error_message: string | null
          external_event_id: string
          external_order_id: string | null
          id: string
          integration_id: string
          merchant_id: string
          order_id: string | null
          processed_at: string | null
          provider: Database["public"]["Enums"]["integration_provider"]
          received_at: string
          status: string
          store_id: string
          topic: string
        }
        ComputedFields: never
        Insert: {
          error_message?: string | null
          external_event_id: string
          external_order_id?: string | null
          id?: string
          integration_id: string
          merchant_id: string
          order_id?: string | null
          processed_at?: string | null
          provider: Database["public"]["Enums"]["integration_provider"]
          received_at?: string
          status: string
          store_id: string
          topic: string
        }
        Update: {
          error_message?: string | null
          external_event_id?: string
          external_order_id?: string | null
          id?: string
          integration_id?: string
          merchant_id?: string
          order_id?: string | null
          processed_at?: string | null
          provider?: Database["public"]["Enums"]["integration_provider"]
          received_at?: string
          status?: string
          store_id?: string
          topic?: string
        }
        Relationships: [
          {
            foreignKeyName: "integration_webhook_events_integration_id_fkey"
            columns: ["integration_id"]
            isOneToOne: false
            referencedRelation: "store_integrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "integration_webhook_events_merchant_id_fkey"
            columns: ["merchant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "integration_webhook_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "integration_webhook_events_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_items: {
        Row: {
          id: string
          product_id: string
          quantity_available: number
          quantity_damaged: number
          quantity_reserved: number
          updated_at: string
          warehouse_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          product_id: string
          quantity_available?: number
          quantity_damaged?: number
          quantity_reserved?: number
          updated_at?: string
          warehouse_id: string
        }
        Update: {
          id?: string
          product_id?: string
          quantity_available?: number
          quantity_damaged?: number
          quantity_reserved?: number
          updated_at?: string
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_items_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_movements: {
        Row: {
          created_at: string
          id: string
          inventory_item_id: string
          movement_type: Database["public"]["Enums"]["inventory_movement_type"]
          notes: string | null
          performed_by: string
          quantity_delta: number
          reference_order_id: string | null
          warehouse_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          inventory_item_id: string
          movement_type: Database["public"]["Enums"]["inventory_movement_type"]
          notes?: string | null
          performed_by: string
          quantity_delta: number
          reference_order_id?: string | null
          warehouse_id: string
        }
        Update: {
          created_at?: string
          id?: string
          inventory_item_id?: string
          movement_type?: Database["public"]["Enums"]["inventory_movement_type"]
          notes?: string | null
          performed_by?: string
          quantity_delta?: number
          reference_order_id?: string | null
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_inventory_movements_order"
            columns: ["reference_order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_inventory_item_id_fkey"
            columns: ["inventory_item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_performed_by_fkey"
            columns: ["performed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      kyc_documents: {
        Row: {
          application_id: string
          doc_kind: Database["public"]["Enums"]["kyc_doc_kind"]
          file_sha256: string | null
          id: string
          mime_type: string
          storage_path: string
          uploaded_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          doc_kind: Database["public"]["Enums"]["kyc_doc_kind"]
          file_sha256?: string | null
          id?: string
          mime_type: string
          storage_path: string
          uploaded_at?: string
          user_id: string
        }
        Update: {
          application_id?: string
          doc_kind?: Database["public"]["Enums"]["kyc_doc_kind"]
          file_sha256?: string | null
          id?: string
          mime_type?: string
          storage_path?: string
          uploaded_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kyc_documents_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "partner_applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kyc_documents_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_accounts: {
        Row: {
          account_code: string
          account_type: Database["public"]["Enums"]["ledger_account_type"]
          created_at: string
          currency: string
          id: string
          is_active: boolean
          owner_id: string | null
          warehouse_id: string | null
        }
        ComputedFields: never
        Insert: {
          account_code: string
          account_type: Database["public"]["Enums"]["ledger_account_type"]
          created_at?: string
          currency?: string
          id?: string
          is_active?: boolean
          owner_id?: string | null
          warehouse_id?: string | null
        }
        Update: {
          account_code?: string
          account_type?: Database["public"]["Enums"]["ledger_account_type"]
          created_at?: string
          currency?: string
          id?: string
          is_active?: boolean
          owner_id?: string | null
          warehouse_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ledger_accounts_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_accounts_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_lines: {
        Row: {
          account_id: string
          created_at: string
          credit_xaf: number
          debit_xaf: number
          id: string
          transaction_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          credit_xaf?: number
          debit_xaf?: number
          id?: string
          transaction_id: string
        }
        Update: {
          account_id?: string
          created_at?: string
          credit_xaf?: number
          debit_xaf?: number
          id?: string
          transaction_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ledger_lines_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "ledger_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_lines_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "v_ledger_account_balances"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "ledger_lines_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "ledger_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_transactions: {
        Row: {
          accounting_rule_id: string | null
          created_at: string
          created_by: string
          delivery_id: string | null
          description: string
          event_type: Database["public"]["Enums"]["ledger_event_type"]
          id: string
          idempotency_key: string
          order_id: string | null
          reference_id: string
          reference_type: string
          reverses_transaction_id: string | null
        }
        ComputedFields: never
        Insert: {
          accounting_rule_id?: string | null
          created_at?: string
          created_by: string
          delivery_id?: string | null
          description: string
          event_type: Database["public"]["Enums"]["ledger_event_type"]
          id?: string
          idempotency_key: string
          order_id?: string | null
          reference_id: string
          reference_type: string
          reverses_transaction_id?: string | null
        }
        Update: {
          accounting_rule_id?: string | null
          created_at?: string
          created_by?: string
          delivery_id?: string | null
          description?: string
          event_type?: Database["public"]["Enums"]["ledger_event_type"]
          id?: string
          idempotency_key?: string
          order_id?: string | null
          reference_id?: string
          reference_type?: string
          reverses_transaction_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ledger_transactions_accounting_rule_id_fkey"
            columns: ["accounting_rule_id"]
            isOneToOne: false
            referencedRelation: "accounting_rules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_transactions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_transactions_delivery_id_fkey"
            columns: ["delivery_id"]
            isOneToOne: false
            referencedRelation: "deliveries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_transactions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_transactions_reverses_transaction_id_fkey"
            columns: ["reverses_transaction_id"]
            isOneToOne: false
            referencedRelation: "ledger_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      legal_acceptances: {
        Row: {
          accepted_at: string
          doc_type: Database["public"]["Enums"]["legal_doc_type"]
          id: string
          intended_plan_code: Database["public"]["Enums"]["plan_code"] | null
          ip_address: unknown
          legal_document_id: string
          profile_choice: string | null
          user_agent: string | null
          user_id: string
          version_snapshot: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          doc_type: Database["public"]["Enums"]["legal_doc_type"]
          id?: string
          intended_plan_code?: Database["public"]["Enums"]["plan_code"] | null
          ip_address?: unknown
          legal_document_id: string
          profile_choice?: string | null
          user_agent?: string | null
          user_id: string
          version_snapshot: string
        }
        Update: {
          accepted_at?: string
          doc_type?: Database["public"]["Enums"]["legal_doc_type"]
          id?: string
          intended_plan_code?: Database["public"]["Enums"]["plan_code"] | null
          ip_address?: unknown
          legal_document_id?: string
          profile_choice?: string | null
          user_agent?: string | null
          user_id?: string
          version_snapshot?: string
        }
        Relationships: [
          {
            foreignKeyName: "legal_acceptances_legal_document_id_fkey"
            columns: ["legal_document_id"]
            isOneToOne: false
            referencedRelation: "legal_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legal_acceptances_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      legal_documents: {
        Row: {
          content_markdown: string
          content_sha256: string
          doc_type: Database["public"]["Enums"]["legal_doc_type"]
          id: string
          is_current: boolean
          published_at: string
          published_by: string | null
          status: string
          title: string
          updated_at: string
          version: string
        }
        ComputedFields: never
        Insert: {
          content_markdown: string
          content_sha256: string
          doc_type: Database["public"]["Enums"]["legal_doc_type"]
          id?: string
          is_current?: boolean
          published_at?: string
          published_by?: string | null
          status?: string
          title: string
          updated_at?: string
          version: string
        }
        Update: {
          content_markdown?: string
          content_sha256?: string
          doc_type?: Database["public"]["Enums"]["legal_doc_type"]
          id?: string
          is_current?: boolean
          published_at?: string
          published_by?: string | null
          status?: string
          title?: string
          updated_at?: string
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "legal_documents_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      merchant_store_stocks: {
        Row: {
          merchant_id: string
          product_id: string
          quantity: number
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          merchant_id: string
          product_id: string
          quantity?: number
          store_id: string
          updated_at?: string
        }
        Update: {
          merchant_id?: string
          product_id?: string
          quantity?: number
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "merchant_store_stocks_merchant_id_fkey"
            columns: ["merchant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "merchant_store_stocks_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "merchant_store_stocks_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          event_type: string
          id: string
          is_read: boolean
          order_id: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          event_type: string
          id?: string
          is_read?: boolean
          order_id?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          event_type?: string
          id?: string
          is_read?: boolean
          order_id?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          external_currency: string | null
          external_unit_price_original: number | null
          id: string
          order_id: string
          product_id: string | null
          product_label: string
          quantity: number
          unit_price_xaf: number | null
        }
        ComputedFields: never
        Insert: {
          external_currency?: string | null
          external_unit_price_original?: number | null
          id?: string
          order_id: string
          product_id?: string | null
          product_label: string
          quantity: number
          unit_price_xaf?: number | null
        }
        Update: {
          external_currency?: string | null
          external_unit_price_original?: number | null
          id?: string
          order_id?: string
          product_id?: string | null
          product_label?: string
          quantity?: number
          unit_price_xaf?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          accounting_rule_id: string | null
          closer_id: string | null
          cod_amount_xaf: number | null
          confirmation_mode: Database["public"]["Enums"]["confirmation_mode"]
          confirmed_at: string | null
          confirmed_by: string | null
          created_at: string
          customer_name: string | null
          customer_phone: string | null
          delivery_landmark: string | null
          external_address_text: string | null
          external_amount_original: number | null
          external_currency: string | null
          external_customer_name: string | null
          external_customer_phone: string | null
          external_order_id: string | null
          external_order_ref: string | null
          gps_lat: number | null
          gps_lng: number | null
          id: string
          merchant_id: string
          needs_verification: boolean
          packaging_type_id: string | null
          prepared_at: string | null
          prepared_by: string | null
          source: Database["public"]["Enums"]["order_source"]
          status: Database["public"]["Enums"]["order_status"]
          store_id: string
          tracking_code: string
          updated_at: string
          verification_note: string | null
          verification_reasons: string[]
          verified_at: string | null
          verified_by: string | null
          warehouse_id: string | null
          zone_id: string | null
        }
        ComputedFields: never
        Insert: {
          accounting_rule_id?: string | null
          closer_id?: string | null
          cod_amount_xaf?: number | null
          confirmation_mode: Database["public"]["Enums"]["confirmation_mode"]
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          customer_name?: string | null
          customer_phone?: string | null
          delivery_landmark?: string | null
          external_address_text?: string | null
          external_amount_original?: number | null
          external_currency?: string | null
          external_customer_name?: string | null
          external_customer_phone?: string | null
          external_order_id?: string | null
          external_order_ref?: string | null
          gps_lat?: number | null
          gps_lng?: number | null
          id?: string
          merchant_id: string
          needs_verification?: boolean
          packaging_type_id?: string | null
          prepared_at?: string | null
          prepared_by?: string | null
          source?: Database["public"]["Enums"]["order_source"]
          status?: Database["public"]["Enums"]["order_status"]
          store_id: string
          tracking_code?: string
          updated_at?: string
          verification_note?: string | null
          verification_reasons?: string[]
          verified_at?: string | null
          verified_by?: string | null
          warehouse_id?: string | null
          zone_id?: string | null
        }
        Update: {
          accounting_rule_id?: string | null
          closer_id?: string | null
          cod_amount_xaf?: number | null
          confirmation_mode?: Database["public"]["Enums"]["confirmation_mode"]
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          customer_name?: string | null
          customer_phone?: string | null
          delivery_landmark?: string | null
          external_address_text?: string | null
          external_amount_original?: number | null
          external_currency?: string | null
          external_customer_name?: string | null
          external_customer_phone?: string | null
          external_order_id?: string | null
          external_order_ref?: string | null
          gps_lat?: number | null
          gps_lng?: number | null
          id?: string
          merchant_id?: string
          needs_verification?: boolean
          packaging_type_id?: string | null
          prepared_at?: string | null
          prepared_by?: string | null
          source?: Database["public"]["Enums"]["order_source"]
          status?: Database["public"]["Enums"]["order_status"]
          store_id?: string
          tracking_code?: string
          updated_at?: string
          verification_note?: string | null
          verification_reasons?: string[]
          verified_at?: string | null
          verified_by?: string | null
          warehouse_id?: string | null
          zone_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_orders_accounting_rule"
            columns: ["accounting_rule_id"]
            isOneToOne: false
            referencedRelation: "accounting_rules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_closer_id_fkey"
            columns: ["closer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_merchant_id_fkey"
            columns: ["merchant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_packaging_type_id_fkey"
            columns: ["packaging_type_id"]
            isOneToOne: false
            referencedRelation: "packaging_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_prepared_by_fkey"
            columns: ["prepared_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "geo_zones"
            referencedColumns: ["id"]
          },
        ]
      }
      packaging_types: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          name: string
          stock_quantity: number
          unit_fee_xaf: number | null
          updated_at: string
          warehouse_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name: string
          stock_quantity?: number
          unit_fee_xaf?: number | null
          updated_at?: string
          warehouse_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name?: string
          stock_quantity?: number
          unit_fee_xaf?: number | null
          updated_at?: string
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "packaging_types_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "packaging_types_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_applications: {
        Row: {
          also_closer: boolean
          also_courier: boolean
          business_category: string | null
          business_city: string | null
          business_district: string | null
          business_landmark: string | null
          business_name: string | null
          closer_availability: Json | null
          closer_experience: string | null
          created_at: string
          id: string
          id_document_type: string
          intended_payment_provider:
            | Database["public"]["Enums"]["payment_provider"]
            | null
          intended_payment_reference: string | null
          intended_plan_code: string | null
          preferred_zones: NonNullable<Json>
          rejection_reason: string | null
          requested_role: Database["public"]["Enums"]["user_role"]
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["application_status"]
          submission_number: number
          updated_at: string
          user_id: string
          vehicle_plate: string | null
          vehicle_type: string | null
        }
        ComputedFields: never
        Insert: {
          also_closer?: boolean
          also_courier?: boolean
          business_category?: string | null
          business_city?: string | null
          business_district?: string | null
          business_landmark?: string | null
          business_name?: string | null
          closer_availability?: Json | null
          closer_experience?: string | null
          created_at?: string
          id?: string
          id_document_type?: string
          intended_payment_provider?:
            | Database["public"]["Enums"]["payment_provider"]
            | null
          intended_payment_reference?: string | null
          intended_plan_code?: string | null
          preferred_zones?: NonNullable<Json>
          rejection_reason?: string | null
          requested_role: Database["public"]["Enums"]["user_role"]
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["application_status"]
          submission_number?: number
          updated_at?: string
          user_id: string
          vehicle_plate?: string | null
          vehicle_type?: string | null
        }
        Update: {
          also_closer?: boolean
          also_courier?: boolean
          business_category?: string | null
          business_city?: string | null
          business_district?: string | null
          business_landmark?: string | null
          business_name?: string | null
          closer_availability?: Json | null
          closer_experience?: string | null
          created_at?: string
          id?: string
          id_document_type?: string
          intended_payment_provider?:
            | Database["public"]["Enums"]["payment_provider"]
            | null
          intended_payment_reference?: string | null
          intended_plan_code?: string | null
          preferred_zones?: NonNullable<Json>
          rejection_reason?: string | null
          requested_role?: Database["public"]["Enums"]["user_role"]
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["application_status"]
          submission_number?: number
          updated_at?: string
          user_id?: string
          vehicle_plate?: string | null
          vehicle_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "partner_applications_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_applications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payouts: {
        Row: {
          amount_xaf: number
          approved_at: string | null
          approved_by: string | null
          beneficiary_id: string
          beneficiary_role: Database["public"]["Enums"]["user_role"]
          created_at: string
          external_reference: string | null
          id: string
          ledger_account_id: string
          ledger_transaction_id: string | null
          paid_at: string | null
          paid_by: string | null
          payment_method: Database["public"]["Enums"]["payment_provider"]
          proof_storage_path: string | null
          rejection_reason: string | null
          status: Database["public"]["Enums"]["payout_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_xaf: number
          approved_at?: string | null
          approved_by?: string | null
          beneficiary_id: string
          beneficiary_role: Database["public"]["Enums"]["user_role"]
          created_at?: string
          external_reference?: string | null
          id?: string
          ledger_account_id: string
          ledger_transaction_id?: string | null
          paid_at?: string | null
          paid_by?: string | null
          payment_method: Database["public"]["Enums"]["payment_provider"]
          proof_storage_path?: string | null
          rejection_reason?: string | null
          status?: Database["public"]["Enums"]["payout_status"]
          updated_at?: string
        }
        Update: {
          amount_xaf?: number
          approved_at?: string | null
          approved_by?: string | null
          beneficiary_id?: string
          beneficiary_role?: Database["public"]["Enums"]["user_role"]
          created_at?: string
          external_reference?: string | null
          id?: string
          ledger_account_id?: string
          ledger_transaction_id?: string | null
          paid_at?: string | null
          paid_by?: string | null
          payment_method?: Database["public"]["Enums"]["payment_provider"]
          proof_storage_path?: string | null
          rejection_reason?: string | null
          status?: Database["public"]["Enums"]["payout_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payouts_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payouts_beneficiary_id_fkey"
            columns: ["beneficiary_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payouts_ledger_account_id_fkey"
            columns: ["ledger_account_id"]
            isOneToOne: false
            referencedRelation: "ledger_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payouts_ledger_account_id_fkey"
            columns: ["ledger_account_id"]
            isOneToOne: false
            referencedRelation: "v_ledger_account_balances"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "payouts_ledger_transaction_id_fkey"
            columns: ["ledger_transaction_id"]
            isOneToOne: false
            referencedRelation: "ledger_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payouts_paid_by_fkey"
            columns: ["paid_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          merchant_id: string
          name: string
          sku: string | null
          store_id: string
          unit_price_xaf: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          merchant_id: string
          name: string
          sku?: string | null
          store_id: string
          unit_price_xaf: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          merchant_id?: string
          name?: string
          sku?: string | null
          store_id?: string
          unit_price_xaf?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_merchant_id_fkey"
            columns: ["merchant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          account_status: Database["public"]["Enums"]["account_status"]
          approved_at: string | null
          approved_by: string | null
          can_close: boolean
          can_deliver: boolean
          city: string | null
          created_at: string
          created_by: string | null
          district: string | null
          email: string
          full_name: string
          id: string
          is_internal_account: boolean
          phone: string
          role: Database["public"]["Enums"]["user_role"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_status?: Database["public"]["Enums"]["account_status"]
          approved_at?: string | null
          approved_by?: string | null
          can_close?: boolean
          can_deliver?: boolean
          city?: string | null
          created_at?: string
          created_by?: string | null
          district?: string | null
          email: string
          full_name: string
          id: string
          is_internal_account?: boolean
          phone: string
          role: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Update: {
          account_status?: Database["public"]["Enums"]["account_status"]
          approved_at?: string | null
          approved_by?: string | null
          can_close?: boolean
          can_deliver?: boolean
          city?: string | null
          created_at?: string
          created_by?: string | null
          district?: string | null
          email?: string
          full_name?: string
          id?: string
          is_internal_account?: boolean
          phone?: string
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      store_integrations: {
        Row: {
          created_at: string
          credentials_encrypted: string | null
          default_confirmation_mode:
            | Database["public"]["Enums"]["confirmation_mode"]
            | null
          external_store_id: string | null
          granted_scopes: string | null
          id: string
          last_error: string | null
          last_synced_at: string | null
          merchant_id: string
          provider: Database["public"]["Enums"]["integration_provider"]
          shop_domain: string | null
          status: Database["public"]["Enums"]["integration_status"]
          store_id: string
          updated_at: string
          webhook_secret_encrypted: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credentials_encrypted?: string | null
          default_confirmation_mode?:
            | Database["public"]["Enums"]["confirmation_mode"]
            | null
          external_store_id?: string | null
          granted_scopes?: string | null
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          merchant_id: string
          provider: Database["public"]["Enums"]["integration_provider"]
          shop_domain?: string | null
          status?: Database["public"]["Enums"]["integration_status"]
          store_id: string
          updated_at?: string
          webhook_secret_encrypted?: string | null
        }
        Update: {
          created_at?: string
          credentials_encrypted?: string | null
          default_confirmation_mode?:
            | Database["public"]["Enums"]["confirmation_mode"]
            | null
          external_store_id?: string | null
          granted_scopes?: string | null
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          merchant_id?: string
          provider?: Database["public"]["Enums"]["integration_provider"]
          shop_domain?: string | null
          status?: Database["public"]["Enums"]["integration_status"]
          store_id?: string
          updated_at?: string
          webhook_secret_encrypted?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "store_integrations_merchant_id_fkey"
            columns: ["merchant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_integrations_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      stores: {
        Row: {
          category: string | null
          city: string
          created_at: string
          district: string
          id: string
          is_active: boolean
          landmark: string
          merchant_id: string
          name: string
          phone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          city: string
          created_at?: string
          district: string
          id?: string
          is_active?: boolean
          landmark: string
          merchant_id: string
          name: string
          phone: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          city?: string
          created_at?: string
          district?: string
          id?: string
          is_active?: boolean
          landmark?: string
          merchant_id?: string
          name?: string
          phone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stores_merchant_id_fkey"
            columns: ["merchant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_payments: {
        Row: {
          amount_xaf: number
          billing_period_end: string | null
          billing_period_start: string | null
          created_at: string
          external_reference: string | null
          failure_reason: string | null
          id: string
          merchant_id: string
          plan_code: Database["public"]["Enums"]["plan_code"]
          proof_storage_path: string | null
          provider: Database["public"]["Enums"]["payment_provider"]
          status: Database["public"]["Enums"]["subscription_payment_status"]
          subscription_id: string
          updated_at: string
          verification_notes: string | null
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount_xaf: number
          billing_period_end?: string | null
          billing_period_start?: string | null
          created_at?: string
          external_reference?: string | null
          failure_reason?: string | null
          id?: string
          merchant_id: string
          plan_code: Database["public"]["Enums"]["plan_code"]
          proof_storage_path?: string | null
          provider: Database["public"]["Enums"]["payment_provider"]
          status?: Database["public"]["Enums"]["subscription_payment_status"]
          subscription_id: string
          updated_at?: string
          verification_notes?: string | null
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          amount_xaf?: number
          billing_period_end?: string | null
          billing_period_start?: string | null
          created_at?: string
          external_reference?: string | null
          failure_reason?: string | null
          id?: string
          merchant_id?: string
          plan_code?: Database["public"]["Enums"]["plan_code"]
          proof_storage_path?: string | null
          provider?: Database["public"]["Enums"]["payment_provider"]
          status?: Database["public"]["Enums"]["subscription_payment_status"]
          subscription_id?: string
          updated_at?: string
          verification_notes?: string | null
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subscription_payments_merchant_id_fkey"
            columns: ["merchant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscription_payments_plan_code_fkey"
            columns: ["plan_code"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "subscription_payments_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscription_payments_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_plans: {
        Row: {
          allows_courier_photos: boolean
          allows_integrations: boolean
          allows_inventory: boolean
          allows_multi_warehouse: boolean
          allows_packaging: boolean
          code: Database["public"]["Enums"]["plan_code"]
          created_at: string
          is_active: boolean
          max_stores: number | null
          monthly_price_xaf: number
          name: string
          notifications_level: string
        }
        ComputedFields: never
        Insert: {
          allows_courier_photos?: boolean
          allows_integrations?: boolean
          allows_inventory?: boolean
          allows_multi_warehouse?: boolean
          allows_packaging?: boolean
          code: Database["public"]["Enums"]["plan_code"]
          created_at?: string
          is_active?: boolean
          max_stores?: number | null
          monthly_price_xaf: number
          name: string
          notifications_level: string
        }
        Update: {
          allows_courier_photos?: boolean
          allows_integrations?: boolean
          allows_inventory?: boolean
          allows_multi_warehouse?: boolean
          allows_packaging?: boolean
          code?: Database["public"]["Enums"]["plan_code"]
          created_at?: string
          is_active?: boolean
          max_stores?: number | null
          monthly_price_xaf?: number
          name?: string
          notifications_level?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          activated_at: string | null
          activated_by: string | null
          activated_payment_id: string | null
          activation_source:
            | Database["public"]["Enums"]["subscription_activation_source"]
            | null
          cancel_at_period_end: boolean
          canceled_at: string | null
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          external_customer_id: string | null
          external_subscription_id: string | null
          grace_until: string | null
          id: string
          merchant_id: string
          payment_channel: Database["public"]["Enums"]["payment_channel"]
          plan_code: Database["public"]["Enums"]["plan_code"]
          status: Database["public"]["Enums"]["subscription_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          activated_by?: string | null
          activated_payment_id?: string | null
          activation_source?:
            | Database["public"]["Enums"]["subscription_activation_source"]
            | null
          cancel_at_period_end?: boolean
          canceled_at?: string | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          external_customer_id?: string | null
          external_subscription_id?: string | null
          grace_until?: string | null
          id?: string
          merchant_id: string
          payment_channel: Database["public"]["Enums"]["payment_channel"]
          plan_code: Database["public"]["Enums"]["plan_code"]
          status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
        }
        Update: {
          activated_at?: string | null
          activated_by?: string | null
          activated_payment_id?: string | null
          activation_source?:
            | Database["public"]["Enums"]["subscription_activation_source"]
            | null
          cancel_at_period_end?: boolean
          canceled_at?: string | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          external_customer_id?: string | null
          external_subscription_id?: string | null
          grace_until?: string | null
          id?: string
          merchant_id?: string
          payment_channel?: Database["public"]["Enums"]["payment_channel"]
          plan_code?: Database["public"]["Enums"]["plan_code"]
          status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_subscriptions_activated_payment"
            columns: ["activated_payment_id"]
            isOneToOne: false
            referencedRelation: "subscription_payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_activated_by_fkey"
            columns: ["activated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_merchant_id_fkey"
            columns: ["merchant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_plan_code_fkey"
            columns: ["plan_code"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["code"]
          },
        ]
      }
      warehouse_incidents: {
        Row: {
          created_at: string
          description: string
          id: string
          incident_type: Database["public"]["Enums"]["warehouse_incident_type"]
          order_id: string | null
          product_id: string | null
          quantity: number
          reported_by: string
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: Database["public"]["Enums"]["incident_status"]
          warehouse_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          incident_type: Database["public"]["Enums"]["warehouse_incident_type"]
          order_id?: string | null
          product_id?: string | null
          quantity?: number
          reported_by: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["incident_status"]
          warehouse_id: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          incident_type?: Database["public"]["Enums"]["warehouse_incident_type"]
          order_id?: string | null
          product_id?: string | null
          quantity?: number
          reported_by?: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["incident_status"]
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_warehouse_incidents_order"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_incidents_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_incidents_reported_by_fkey"
            columns: ["reported_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_incidents_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_incidents_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      warehouses: {
        Row: {
          address_landmark: string
          city: string
          code: string
          created_at: string
          created_by: string | null
          district: string
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address_landmark: string
          city: string
          code: string
          created_at?: string
          created_by?: string | null
          district: string
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          address_landmark?: string
          city?: string
          code?: string
          created_at?: string
          created_by?: string | null
          district?: string
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "warehouses_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      v_ledger_account_balances: {
        Row: {
          account_code: string | null
          account_id: string | null
          account_type:
            | Database["public"]["Enums"]["ledger_account_type"]
            | null
          currency: string | null
          net_credit_balance_xaf: number | null
          owner_id: string | null
          total_credits_xaf: number | null
          total_debits_xaf: number | null
          warehouse_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "ledger_accounts_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_accounts_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      accept_current_legal_documents: {
        Args: {
          p_cgu_document_id: string
          p_intended_plan_code?: string | null
          p_privacy_document_id: string
          p_profile_choice?: string | null
        }
        Returns: Json
      }
      accrue_courier_delivery_fees: {
        Args: { p_courier_id?: string | null}
        Returns: number
      }
      admin_verify_and_update_imported_order: {
        Args: {
          p_cod_amount_xaf: number
          p_customer_name: string
          p_customer_phone: string
          p_delivery_landmark: string
          p_fallback_item_label?: string | null
          p_fallback_item_quantity?: number | null
          p_fallback_item_unit_price_xaf?: number | null
          p_item_prices?: Json | null
          p_order_id: string
          p_verification_note?: string | null
          p_zone_id: string
        }
        Returns: Json
      }
      assert_courier_within_cash_holding_cap: {
        Args: { p_courier_id: string }
        Returns: undefined
      }
      assign_order_to_closer: {
        Args: { p_closer_id: string; p_order_id: string }
        Returns: Json
      }
      assign_order_to_courier: {
        Args: { p_courier_id: string; p_order_id: string }
        Returns: Json
      }
      closer_process_order: {
        Args: { p_action: string; p_note?: string | null; p_order_id: string }
        Returns: Json
      }
      courier_propose_delivery_fee: {
        Args: {
          p_delivery_id: string
          p_note?: string | null
          p_proposed_fee_xaf: number
        }
        Returns: Json
      }
      courier_record_delivery_proof: {
        Args: {
          p_delivery_id: string
          p_proof_type: Database["public"]["Enums"]["proof_type"]
          p_storage_path: string
        }
        Returns: string
      }
      courier_update_delivery_step: {
        Args: {
          p_cash_collected_xaf?: number | null
          p_collection_method?: Database["public"]["Enums"]["collection_method"] | null
          p_delivery_id: string
          p_failed_reason?: string | null
          p_note?: string | null
          p_proof_storage_path?: string | null
          p_target_status: Database["public"]["Enums"]["order_status"]
        }
        Returns: Json
      }
      create_direction_courier_payout: {
        Args: {
          p_amount_xaf: number
          p_courier_id: string
          p_payment_method: Database["public"]["Enums"]["payment_provider"]
        }
        Returns: string
      }
      create_geo_zone: {
        Args: { p_city: string; p_district: string; p_region: string }
        Returns: string
      }
      create_merchant_manual_order: {
        Args: {
          p_cod_amount_xaf: number
          p_confirmation_mode: Database["public"]["Enums"]["confirmation_mode"]
          p_customer_name: string
          p_customer_phone: string
          p_delivery_landmark: string
          p_items: Json
          p_store_id: string
          p_zone_id: string
        }
        Returns: string
      }
      current_user_account_status: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["account_status"]
      }
      current_user_approved_at: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      current_user_approved_by: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      current_user_created_by: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      current_user_is_internal: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      current_user_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["user_role"]
      }
      decide_courier_delivery_fee: {
        Args: {
          p_approved_fee_xaf?: number | null
          p_decision: string
          p_delivery_id: string
          p_note?: string | null
        }
        Returns: Json
      }
      decide_courier_payout: {
        Args: {
          p_decision: string
          p_external_reference?: string | null
          p_payout_id: string
          p_proof_storage_path?: string | null
          p_rejection_reason?: string | null
        }
        Returns: Json
      }
      direction_publish_legal_document: {
        Args: {
          p_content_markdown?: string | null
          p_doc_type: Database["public"]["Enums"]["legal_doc_type"]
          p_draft_id?: string | null
          p_title?: string | null
          p_version?: string | null
        }
        Returns: string
      }
      direction_save_legal_draft: {
        Args: {
          p_content_markdown: string
          p_doc_type: Database["public"]["Enums"]["legal_doc_type"]
          p_draft_id?: string | null
          p_title: string
          p_version: string
        }
        Returns: string
      }
      direction_update_admin_permissions: {
        Args: {
          p_admin_id: string
          p_can_approve_courier_fees: boolean
          p_can_dispatch: boolean
          p_can_manage_warehouse: boolean
          p_can_manage_zones: boolean
          p_can_reconcile_cash: boolean
          p_can_review_kyc: boolean
          p_can_verify_local_payments: boolean
          p_can_view_delivery_proofs: boolean
        }
        Returns: Json
      }
      ensure_provisional_partner_profile: {
        Args: {
          p_email?: string | null
          p_full_name: string
          p_phone: string
          p_profile_choice: string
        }
        Returns: undefined
      }
      generate_public_tracking_code: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_courier_financial_rules_summary: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_courier_unreconciled_cash_xaf: {
        Args: { p_courier_id: string }
        Returns: number
      }
      get_public_parcel_tracking: {
        Args: { p_tracking_code: string }
        Returns: Json
      }
      has_active_merchant_subscription: {
        Args: { p_merchant_id: string }
        Returns: boolean
      }
      has_admin_permission: { Args: { p_permission: string }; Returns: boolean }
      ingest_integration_order: {
        Args: {
          p_cod_amount_xaf: number | null
          p_customer_name: string | null
          p_customer_phone: string | null
          p_delivery_landmark: string | null
          p_external_address_text?: string | null
          p_external_amount_original?: number | null
          p_external_currency?: string | null
          p_external_customer_name?: string | null
          p_external_customer_phone?: string | null
          p_external_event_id: string
          p_external_order_id: string
          p_external_order_ref?: string | null
          p_integration_id: string
          p_items: Json
          p_needs_verification?: boolean | null
          p_provider: Database["public"]["Enums"]["integration_provider"]
          p_topic: string
          p_verification_reasons?: string[] | null
          p_zone_id: string | null
        }
        Returns: Json
      }
      internal_accrue_courier_fees: {
        Args: { p_actor_id: string; p_courier_id: string }
        Returns: number
      }
      internal_register_delivery_proof: {
        Args: {
          p_courier_id: string
          p_delivery_id: string
          p_order_id: string
          p_proof_type: Database["public"]["Enums"]["proof_type"]
          p_storage_path: string
        }
        Returns: string
      }
      is_approved_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_approved_closer: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_approved_courier: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_approved_merchant: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_approved_user: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_direction: { Args: Record<PropertyKey, never>; Returns: boolean }
      merchant_create_store: {
        Args: {
          p_category: string | null
          p_city: string
          p_district: string
          p_landmark: string
          p_name: string
          p_phone: string
        }
        Returns: string
      }
      merchant_decide_order: {
        Args: { p_action: string; p_note?: string | null; p_order_id: string }
        Returns: undefined
      }
      merchant_disconnect_store_integration: {
        Args: { p_integration_id: string }
        Returns: Json
      }
      merchant_set_integration_confirmation_mode: {
        Args: {
          p_confirmation_mode: Database["public"]["Enums"]["confirmation_mode"]
          p_provider: Database["public"]["Enums"]["integration_provider"]
          p_store_id: string
        }
        Returns: Json
      }
      merchant_update_store: {
        Args: {
          p_category: string | null
          p_city: string
          p_district: string
          p_is_active: boolean
          p_landmark: string
          p_name: string
          p_phone: string
          p_store_id: string
        }
        Returns: Json
      }
      merchant_upsert_product: {
        Args: {
          p_is_active?: boolean | null
          p_name: string
          p_product_id?: string | null
          p_sku: string | null
          p_store_id: string
          p_store_stock_quantity: number
          p_unit_price_xaf: number
        }
        Returns: string
      }
      publish_accounting_rule: {
        Args: {
          p_closer_share_xaf: number
          p_confirmation_fee_total_xaf: number
          p_effective_from?: string | null
          p_effective_until?: string | null
          p_failed_delivery_courier_pct?: number | null
          p_max_courier_cash_holding_xaf?: number | null
          p_platform_confirmation_share_xaf: number
          p_rule_name: string
          p_warehouse_share_xaf: number
        }
        Returns: string
      }
      reconcile_courier_cash: {
        Args: {
          p_courier_id: string
          p_declared_cash_xaf: number
          p_notes?: string | null
          p_received_cash_xaf: number
        }
        Returns: Json
      }
      record_integration_webhook_outcome: {
        Args: {
          p_error_message?: string | null
          p_external_event_id: string
          p_external_order_id: string | null
          p_integration_id: string
          p_outcome: string
          p_provider: Database["public"]["Enums"]["integration_provider"]
          p_topic: string
        }
        Returns: Json
      }
      request_courier_payout: {
        Args: {
          p_amount_xaf: number
          p_payment_method: Database["public"]["Enums"]["payment_provider"]
        }
        Returns: string
      }
      resolve_cash_dispute: {
        Args: { p_dispute_id: string; p_resolution_note: string }
        Returns: string
      }
      reverse_accounting_entry: {
        Args: { p_reason: string; p_transaction_id: string }
        Returns: string
      }
      reverse_ledger_transaction: {
        Args: { p_reason: string; p_transaction_id: string }
        Returns: string
      }
      review_kyc_application: {
        Args: {
          p_application_id: string
          p_decision: string
          p_rejection_reason?: string | null
        }
        Returns: undefined
      }
      set_geo_zone_active: {
        Args: { p_is_active: boolean; p_zone_id: string }
        Returns: Json
      }
      submit_kyc_application: {
        Args: {
          p_also_closer?: boolean | null
          p_also_courier?: boolean | null
          p_business_category?: string | null
          p_business_city?: string | null
          p_business_district?: string | null
          p_business_landmark?: string | null
          p_business_name?: string | null
          p_cgu_document_id?: string | null
          p_city: string
          p_closer_availability?: Json | null
          p_closer_experience?: string | null
          p_district: string
          p_docs?: Json | null
          p_email: string
          p_full_name: string
          p_id_document_type?: string | null
          p_intended_payment_provider?: string | null
          p_intended_payment_reference?: string | null
          p_intended_plan_code?: string | null
          p_phone: string
          p_preferred_zones?: Json | null
          p_privacy_document_id?: string | null
          p_profile_choice: string
          p_vehicle_plate?: string | null
          p_vehicle_type?: string | null
        }
        Returns: string
      }
      warehouse_record_stock_receipt: {
        Args: {
          p_notes?: string | null
          p_product_id: string
          p_quantity: number
          p_warehouse_id: string
        }
        Returns: string
      }
      warehouse_report_incident: {
        Args: {
          p_deduct_damaged_stock?: boolean | null
          p_description: string
          p_incident_type: Database["public"]["Enums"]["warehouse_incident_type"]
          p_order_id?: string | null
          p_product_id?: string | null
          p_quantity: number
          p_warehouse_id: string
        }
        Returns: string
      }
      warehouse_transition_order: {
        Args: {
          p_action: string
          p_note?: string | null
          p_order_id: string
          p_packaging_type_id?: string | null
          p_restock_on_return?: boolean | null
          p_warehouse_id?: string | null
        }
        Returns: Database["public"]["Enums"]["order_status"]
      }
    }
    Enums: {
      account_status: "pending_review" | "approved" | "rejected" | "suspended"
      application_status: "pending_review" | "approved" | "rejected"
      collection_method: "cash" | "airtel_money" | "moov_money" | "prepaid"
      confirmation_mode: "merchant" | "closer"
      courier_fee_status:
        | "awaiting_proposal"
        | "awaiting_approval"
        | "approved"
        | "rejected"
      delivery_fee_action:
        | "proposed"
        | "counter_proposed"
        | "approved"
        | "rejected"
      dispute_status: "open" | "under_review" | "resolved"
      dispute_type:
        | "cash_shortage"
        | "cash_surplus"
        | "damaged_goods"
        | "customer_refund"
        | "fee_dispute"
      incident_status: "open" | "resolved"
      integration_provider: "shopify" | "youcan" | "wix" | "adafriq"
      integration_status: "disconnected" | "connected" | "error" | "paused"
      inventory_movement_type:
        | "inbound_receipt"
        | "reservation"
        | "preparation_pack"
        | "outbound_dispatch"
        | "return_restock"
        | "damaged_writeoff"
        | "adjustment"
      kyc_doc_kind: "id_front" | "id_back" | "selfie"
      ledger_account_type:
        | "platform_subscription_revenue"
        | "platform_confirmation_revenue"
        | "platform_delivery_margin"
        | "platform_cash_clearing"
        | "warehouse_operating_revenue"
        | "closer_payable"
        | "courier_fee_payable"
        | "courier_cash_custody"
        | "merchant_payable"
        | "dispute_suspense"
      ledger_event_type:
        | "subscription_confirmed"
        | "order_confirmed_closer"
        | "order_confirmed_merchant"
        | "packaging_charged"
        | "cod_collected"
        | "delivery_fee_accrued"
        | "failed_delivery_fee"
        | "courier_cash_deposited"
        | "payout_executed"
        | "refund_adjustment"
        | "dispute_transfer"
        | "reversal"
      legal_doc_type: "cgu" | "privacy_policy"
      order_source: "manual" | "shopify" | "youcan" | "wix" | "adafriq"
      order_status:
        | "new"
        | "pending_confirmation"
        | "confirmed"
        | "preparing"
        | "ready_for_pickup"
        | "picked_up"
        | "in_transit"
        | "delivered"
        | "delivery_failed"
        | "returned_to_warehouse"
        | "returned_to_merchant"
        | "canceled"
        | "refunded"
      payment_channel: "manual_local" | "stripe_optional"
      payment_provider:
        | "airtel_money"
        | "moov_money"
        | "bank_transfer"
        | "cash_agency"
        | "stripe"
      payout_status: "requested" | "approved" | "paid" | "rejected"
      plan_code: "standard" | "pro" | "pro_max"
      proof_type: "pickup" | "delivered" | "delivery_failed" | "returned"
      reconciliation_status: "matched" | "variance_open" | "resolved"
      subscription_activation_source:
        | "local_payment_verified"
        | "stripe_server_webhook"
      subscription_payment_status:
        | "pending_verification"
        | "confirmed"
        | "failed"
        | "rejected"
      subscription_status:
        | "pending_initial_payment"
        | "active"
        | "grace_period"
        | "past_due_locked"
        | "canceled"
      user_role:
        | "direction"
        | "admin"
        | "merchant_standard"
        | "merchant_pro"
        | "merchant_pro_max"
        | "closer"
        | "courier"
      warehouse_incident_type:
        | "damaged_product"
        | "missing_item"
        | "packaging_issue"
        | "return_anomaly"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      account_status: ["pending_review", "approved", "rejected", "suspended"],
      application_status: ["pending_review", "approved", "rejected"],
      collection_method: ["cash", "airtel_money", "moov_money", "prepaid"],
      confirmation_mode: ["merchant", "closer"],
      courier_fee_status: [
        "awaiting_proposal",
        "awaiting_approval",
        "approved",
        "rejected",
      ],
      delivery_fee_action: [
        "proposed",
        "counter_proposed",
        "approved",
        "rejected",
      ],
      dispute_status: ["open", "under_review", "resolved"],
      dispute_type: [
        "cash_shortage",
        "cash_surplus",
        "damaged_goods",
        "customer_refund",
        "fee_dispute",
      ],
      incident_status: ["open", "resolved"],
      integration_provider: ["shopify", "youcan", "wix", "adafriq"],
      integration_status: ["disconnected", "connected", "error", "paused"],
      inventory_movement_type: [
        "inbound_receipt",
        "reservation",
        "preparation_pack",
        "outbound_dispatch",
        "return_restock",
        "damaged_writeoff",
        "adjustment",
      ],
      kyc_doc_kind: ["id_front", "id_back", "selfie"],
      ledger_account_type: [
        "platform_subscription_revenue",
        "platform_confirmation_revenue",
        "platform_delivery_margin",
        "platform_cash_clearing",
        "warehouse_operating_revenue",
        "closer_payable",
        "courier_fee_payable",
        "courier_cash_custody",
        "merchant_payable",
        "dispute_suspense",
      ],
      ledger_event_type: [
        "subscription_confirmed",
        "order_confirmed_closer",
        "order_confirmed_merchant",
        "packaging_charged",
        "cod_collected",
        "delivery_fee_accrued",
        "failed_delivery_fee",
        "courier_cash_deposited",
        "payout_executed",
        "refund_adjustment",
        "dispute_transfer",
        "reversal",
      ],
      legal_doc_type: ["cgu", "privacy_policy"],
      order_source: ["manual", "shopify", "youcan", "wix", "adafriq"],
      order_status: [
        "new",
        "pending_confirmation",
        "confirmed",
        "preparing",
        "ready_for_pickup",
        "picked_up",
        "in_transit",
        "delivered",
        "delivery_failed",
        "returned_to_warehouse",
        "returned_to_merchant",
        "canceled",
        "refunded",
      ],
      payment_channel: ["manual_local", "stripe_optional"],
      payment_provider: [
        "airtel_money",
        "moov_money",
        "bank_transfer",
        "cash_agency",
        "stripe",
      ],
      payout_status: ["requested", "approved", "paid", "rejected"],
      plan_code: ["standard", "pro", "pro_max"],
      proof_type: ["pickup", "delivered", "delivery_failed", "returned"],
      reconciliation_status: ["matched", "variance_open", "resolved"],
      subscription_activation_source: [
        "local_payment_verified",
        "stripe_server_webhook",
      ],
      subscription_payment_status: [
        "pending_verification",
        "confirmed",
        "failed",
        "rejected",
      ],
      subscription_status: [
        "pending_initial_payment",
        "active",
        "grace_period",
        "past_due_locked",
        "canceled",
      ],
      user_role: [
        "direction",
        "admin",
        "merchant_standard",
        "merchant_pro",
        "merchant_pro_max",
        "closer",
        "courier",
      ],
      warehouse_incident_type: [
        "damaged_product",
        "missing_item",
        "packaging_issue",
        "return_anomaly",
      ],
    },
  },
} as const

