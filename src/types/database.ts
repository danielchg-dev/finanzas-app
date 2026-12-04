// Tipos generados a partir del esquema de Supabase. No editar a mano:
// se regeneran cada vez que cambia la base de datos.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      accounts: {
        Row: {
          color: string
          created_at: string
          currency: string
          icon: string
          id: string
          initial_balance: number
          is_archived: boolean
          name: string
          type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          currency?: string
          icon?: string
          id?: string
          initial_balance?: number
          is_archived?: boolean
          name: string
          type: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          color?: string
          created_at?: string
          currency?: string
          icon?: string
          id?: string
          initial_balance?: number
          is_archived?: boolean
          name?: string
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_summaries: {
        Row: {
          content: NonNullable<Json>
          created_at: string
          generated_on: string
          id: string
          period: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: NonNullable<Json>
          created_at?: string
          generated_on: string
          id?: string
          period: string
          user_id?: string
        }
        Update: {
          content?: NonNullable<Json>
          created_at?: string
          generated_on?: string
          id?: string
          period?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_usage: {
        Row: {
          count: number
          day: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          day: string
          user_id: string
        }
        Update: {
          count?: number
          day?: string
          user_id?: string
        }
        Relationships: []
      }
      budgets: {
        Row: {
          alert_threshold: number
          amount: number
          category_id: string
          created_at: string
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alert_threshold?: number
          amount: number
          category_id: string
          created_at?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          alert_threshold?: number
          amount?: number
          category_id?: string
          created_at?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "budgets_category_id_user_id_fkey"
            columns: ["category_id", "user_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      categories: {
        Row: {
          color: string
          created_at: string
          icon: string
          id: string
          is_archived: boolean
          kind: string
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          icon?: string
          id?: string
          is_archived?: boolean
          kind: string
          name: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          color?: string
          created_at?: string
          icon?: string
          id?: string
          is_archived?: boolean
          kind?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      debt_payments: {
        Row: {
          amount: number
          created_at: string
          debt_id: string
          id: string
          kind: string
          note: string | null
          occurred_on: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          debt_id: string
          id?: string
          kind?: string
          note?: string | null
          occurred_on?: string
          user_id?: string
        }
        Update: {
          amount?: number
          created_at?: string
          debt_id?: string
          id?: string
          kind?: string
          note?: string | null
          occurred_on?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "debt_payments_debt_id_user_id_fkey"
            columns: ["debt_id", "user_id"]
            isOneToOne: false
            referencedRelation: "debts"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      debts: {
        Row: {
          amount: number
          counterparty: string | null
          created_at: string
          direction: string
          id: string
          installment: number | null
          interest_rate: number | null
          is_archived: boolean
          name: string
          note: string | null
          payment_day: number | null
          rate_period: string | null
          start_date: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          counterparty?: string | null
          created_at?: string
          direction: string
          id?: string
          installment?: number | null
          interest_rate?: number | null
          is_archived?: boolean
          name: string
          note?: string | null
          payment_day?: number | null
          rate_period?: string | null
          start_date?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          amount?: number
          counterparty?: string | null
          created_at?: string
          direction?: string
          id?: string
          installment?: number | null
          interest_rate?: number | null
          is_archived?: boolean
          name?: string
          note?: string | null
          payment_day?: number | null
          rate_period?: string | null
          start_date?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      goal_contributions: {
        Row: {
          amount: number
          created_at: string
          goal_id: string
          id: string
          note: string | null
          occurred_on: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          goal_id: string
          id?: string
          note?: string | null
          occurred_on?: string
          user_id?: string
        }
        Update: {
          amount?: number
          created_at?: string
          goal_id?: string
          id?: string
          note?: string | null
          occurred_on?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goal_contributions_goal_id_user_id_fkey"
            columns: ["goal_id", "user_id"]
            isOneToOne: false
            referencedRelation: "savings_goals"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      imports: {
        Row: {
          account_id: string
          created_at: string
          file_name: string | null
          id: string
          row_count: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          file_name?: string | null
          id?: string
          row_count?: number
          user_id?: string
        }
        Update: {
          account_id?: string
          created_at?: string
          file_name?: string | null
          id?: string
          row_count?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "imports_account_id_user_id_fkey"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          currency: string
          full_name: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          full_name?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          currency?: string
          full_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      recurring_transactions: {
        Row: {
          account_id: string
          amount: number
          anchor_day: number
          category_id: string | null
          created_at: string
          frequency: string
          id: string
          interval_count: number
          is_active: boolean
          name: string
          next_due: string
          note: string | null
          type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          amount: number
          anchor_day: number
          category_id?: string | null
          created_at?: string
          frequency: string
          id?: string
          interval_count?: number
          is_active?: boolean
          name: string
          next_due: string
          note?: string | null
          type: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          account_id?: string
          amount?: number
          anchor_day?: number
          category_id?: string | null
          created_at?: string
          frequency?: string
          id?: string
          interval_count?: number
          is_active?: boolean
          name?: string
          next_due?: string
          note?: string | null
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_transactions_account_id_user_id_fkey"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "recurring_transactions_category_id_user_id_fkey"
            columns: ["category_id", "user_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      savings_goals: {
        Row: {
          color: string
          created_at: string
          icon: string
          id: string
          is_archived: boolean
          name: string
          target_amount: number
          target_date: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          icon?: string
          id?: string
          is_archived?: boolean
          name: string
          target_amount: number
          target_date?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          color?: string
          created_at?: string
          icon?: string
          id?: string
          is_archived?: boolean
          name?: string
          target_amount?: number
          target_date?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      trips: {
        Row: {
          budget: number | null
          created_at: string
          currency: string
          destination: string | null
          end_date: string
          exchange_rate: number
          id: string
          is_archived: boolean
          name: string
          note: string | null
          start_date: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          budget?: number | null
          created_at?: string
          currency?: string
          destination?: string | null
          end_date: string
          exchange_rate?: number
          id?: string
          is_archived?: boolean
          name: string
          note?: string | null
          start_date: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          budget?: number | null
          created_at?: string
          currency?: string
          destination?: string | null
          end_date?: string
          exchange_rate?: number
          id?: string
          is_archived?: boolean
          name?: string
          note?: string | null
          start_date?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          account_id: string
          amount: number
          category_id: string | null
          created_at: string
          debt_payment_id: string | null
          id: string
          import_id: string | null
          note: string | null
          occurred_on: string
          recurring_id: string | null
          to_account_id: string | null
          trip_id: string | null
          type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          amount: number
          category_id?: string | null
          created_at?: string
          debt_payment_id?: string | null
          id?: string
          import_id?: string | null
          note?: string | null
          occurred_on?: string
          recurring_id?: string | null
          to_account_id?: string | null
          trip_id?: string | null
          type: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          account_id?: string
          amount?: number
          category_id?: string | null
          created_at?: string
          debt_payment_id?: string | null
          id?: string
          import_id?: string | null
          note?: string | null
          occurred_on?: string
          recurring_id?: string | null
          to_account_id?: string | null
          trip_id?: string | null
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_account_id_user_id_fkey"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id", "user_id"]
          },
          {
            foreignKeyName: "transactions_account_id_user_id_fkey"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "transactions_category_id_user_id_fkey"
            columns: ["category_id", "user_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "transactions_to_account_id_user_id_fkey"
            columns: ["to_account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id", "user_id"]
          },
          {
            foreignKeyName: "transactions_to_account_id_user_id_fkey"
            columns: ["to_account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      trip_members: {
        Row: {
          created_at: string
          id: string
          is_me: boolean
          name: string
          trip_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_me?: boolean
          name: string
          trip_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_me?: boolean
          name?: string
          trip_id?: string
          user_id?: string
        }
        Relationships: []
      }
      trip_expense_shares: {
        Row: {
          amount: number
          expense_id: string
          member_id: string
          trip_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          expense_id: string
          member_id: string
          trip_id: string
          user_id?: string
        }
        Update: {
          amount?: number
          expense_id?: string
          member_id?: string
          trip_id?: string
          user_id?: string
        }
        Relationships: []
      }
      trip_expenses: {
        Row: {
          amount: number
          amount_cop: number
          category: string
          created_at: string
          currency: string
          description: string
          exchange_rate: number
          id: string
          note: string | null
          occurred_on: string
          paid_by: string
          transaction_id: string | null
          trip_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          amount_cop?: number
          category?: string
          created_at?: string
          currency?: string
          description: string
          exchange_rate?: number
          id?: string
          note?: string | null
          occurred_on?: string
          paid_by: string
          transaction_id?: string | null
          trip_id: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          amount?: number
          amount_cop?: number
          category?: string
          created_at?: string
          currency?: string
          description?: string
          exchange_rate?: number
          id?: string
          note?: string | null
          occurred_on?: string
          paid_by?: string
          transaction_id?: string | null
          trip_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      trip_settlements: {
        Row: {
          amount: number
          created_at: string
          from_member: string
          id: string
          occurred_on: string
          to_member: string
          transaction_id: string | null
          trip_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          from_member: string
          id?: string
          occurred_on?: string
          to_member: string
          transaction_id?: string | null
          trip_id: string
          user_id?: string
        }
        Update: {
          amount?: number
          created_at?: string
          from_member?: string
          id?: string
          occurred_on?: string
          to_member?: string
          transaction_id?: string | null
          trip_id?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      trip_summaries: {
        Row: {
          budget: number | null
          created_at: string | null
          currency: string | null
          destination: string | null
          end_date: string | null
          exchange_rate: number | null
          expense_count: number | null
          group_spent: number | null
          id: string | null
          is_archived: boolean | null
          member_count: number | null
          my_spent: number | null
          name: string | null
          note: string | null
          start_date: string | null
          user_id: string | null
        }
        Relationships: []
      }
      account_balances: {
        Row: {
          account_id: string | null
          balance: number | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      debt_summaries: {
        Row: {
          amount: number | null
          balance: number | null
          charged: number | null
          counterparty: string | null
          created_at: string | null
          direction: string | null
          id: string | null
          installment: number | null
          interest_rate: number | null
          is_archived: boolean | null
          last_payment_on: string | null
          name: string | null
          note: string | null
          paid: number | null
          payment_day: number | null
          rate_period: string | null
          start_date: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      goal_summaries: {
        Row: {
          color: string | null
          created_at: string | null
          icon: string | null
          id: string | null
          is_archived: boolean | null
          last_contribution_on: string | null
          name: string | null
          saved: number | null
          target_amount: number | null
          target_date: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      budget_status: {
        Args: { p_month?: string }
        Returns: {
          alert_threshold: number
          budget_amount: number
          budget_id: string
          category_id: string
          category_name: string
          color: string
          icon: string
          spent: number
        }[]
      }
      monthly_totals: {
        Args: { p_months?: number; p_today?: string }
        Returns: {
          expense: number
          expense_to_day: number
          income: number
          month: string
        }[]
      }
      consume_ai_quota: {
        Args: { p_limit: number; p_user_id: string }
        Returns: number
      }
      delete_debt_payment: {
        Args: { p_payment_id: string }
        Returns: undefined
      }
      import_transactions: {
        Args: { p_account_id: string; p_file_name: string; p_rows: Json }
        Returns: string
      }
      delete_trip_expense: {
        Args: { p_expense_id: string }
        Returns: undefined
      }
      delete_trip_settlement: {
        Args: { p_settlement_id: string }
        Returns: undefined
      }
      release_ai_quota: { Args: { p_user_id: string }; Returns: undefined }
      save_trip_expense: {
        Args: {
          p_account_id: string | null
          p_amount: number
          p_category: string
          p_currency: string
          p_description: string
          p_exchange_rate: number
          p_expense_id: string | null
          p_note: string | null
          p_occurred_on: string
          p_paid_by: string
          p_shares: Json
          p_trip_id: string
        }
        Returns: string
      }
      save_trip_settlement: {
        Args: {
          p_account_id: string | null
          p_amount: number
          p_from: string
          p_occurred_on: string
          p_to: string
          p_trip_id: string
        }
        Returns: string
      }
      monthly_summary: {
        Args: { p_month?: string }
        Returns: {
          category_id: string
          category_name: string
          color: string
          icon: string
          kind: string
          total: number
        }[]
      }
      register_debt_payment: {
        Args: {
          p_account_id: string | null
          p_amount: number
          p_category_id: string | null
          p_debt_id: string
          p_kind: string
          p_note: string | null
          p_occurred_on: string
        }
        Returns: string
      }
      register_recurring: {
        Args: {
          p_account_id: string
          p_amount: number
          p_category_id: string | null
          p_next_due: string
          p_note: string | null
          p_occurred_on: string
          p_recurring_id: string
        }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
