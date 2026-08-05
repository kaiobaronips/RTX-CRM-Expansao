export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      activities: {
        Row: {
          activity_type: string
          completed_at: string | null
          created_at: string
          description: string | null
          due_date: string | null
          id: string
          lead_id: string | null
          opportunity_id: string | null
          status: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          activity_type: string
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          id?: string
          lead_id?: string | null
          opportunity_id?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          activity_type?: string
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          id?: string
          lead_id?: string | null
          opportunity_id?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      advisors: {
        Row: {
          branch_id: string
          commission_rate: number | null
          created_at: string
          executive_id: string | null
          id: string
          name: string
          onboarding_start_date: string | null
          performance_status: string
          status: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          branch_id: string
          commission_rate?: number | null
          created_at?: string
          executive_id?: string | null
          id?: string
          name: string
          onboarding_start_date?: string | null
          performance_status?: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          branch_id?: string
          commission_rate?: number | null
          created_at?: string
          executive_id?: string | null
          id?: string
          name?: string
          onboarding_start_date?: string | null
          performance_status?: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "advisors_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "advisors_executive_id_fkey"
            columns: ["executive_id"]
            isOneToOne: false
            referencedRelation: "executives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "advisors_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          created_at: string
          id: string
          ip_address: string | null
          new_value: Json | null
          old_value: Json | null
          resource: string
          resource_id: string | null
          user_id: string | null
        }
        Insert: {
          action: string
          created_at?: string
          id?: string
          ip_address?: string | null
          new_value?: Json | null
          old_value?: Json | null
          resource: string
          resource_id?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          ip_address?: string | null
          new_value?: Json | null
          old_value?: Json | null
          resource?: string
          resource_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      branches: {
        Row: {
          created_at: string
          executive_id: string | null
          id: string
          name: string
          start_date: string | null
          state: string | null
          status: string
          tier: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          executive_id?: string | null
          id?: string
          name: string
          start_date?: string | null
          state?: string | null
          status?: string
          tier: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          executive_id?: string | null
          id?: string
          name?: string
          start_date?: string | null
          state?: string | null
          status?: string
          tier?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "branches_executive_fk"
            columns: ["executive_id"]
            isOneToOne: false
            referencedRelation: "executives"
            referencedColumns: ["id"]
          },
        ]
      }
      capital_contributions: {
        Row: {
          advisor_id: string | null
          amount: number
          branch_id: string
          contribution_date: string
          created_at: string
          executive_id: string | null
          id: string
          investor_id: string
          product_id: string | null
          status: string
          updated_at: string
        }
        Insert: {
          advisor_id?: string | null
          amount: number
          branch_id: string
          contribution_date: string
          created_at?: string
          executive_id?: string | null
          id?: string
          investor_id: string
          product_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          advisor_id?: string | null
          amount?: number
          branch_id?: string
          contribution_date?: string
          created_at?: string
          executive_id?: string | null
          id?: string
          investor_id?: string
          product_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "capital_contributions_advisor_id_fkey"
            columns: ["advisor_id"]
            isOneToOne: false
            referencedRelation: "advisors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "capital_contributions_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "capital_contributions_executive_id_fkey"
            columns: ["executive_id"]
            isOneToOne: false
            referencedRelation: "executives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "capital_contributions_investor_id_fkey"
            columns: ["investor_id"]
            isOneToOne: false
            referencedRelation: "investors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "capital_contributions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      commissions: {
        Row: {
          advisor_id: string | null
          base_amount: number
          branch_id: string
          commission_amount: number
          commission_rate: number
          created_at: string
          executive_id: string | null
          id: string
          period_end: string
          period_start: string
          status: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          advisor_id?: string | null
          base_amount: number
          branch_id: string
          commission_amount: number
          commission_rate: number
          created_at?: string
          executive_id?: string | null
          id?: string
          period_end: string
          period_start: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          advisor_id?: string | null
          base_amount?: number
          branch_id?: string
          commission_amount?: number
          commission_rate?: number
          created_at?: string
          executive_id?: string | null
          id?: string
          period_end?: string
          period_start?: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "commissions_advisor_id_fkey"
            columns: ["advisor_id"]
            isOneToOne: false
            referencedRelation: "advisors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissions_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissions_executive_id_fkey"
            columns: ["executive_id"]
            isOneToOne: false
            referencedRelation: "executives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      executives: {
        Row: {
          branch_id: string
          commission_rate: number | null
          created_at: string
          id: string
          management_fee_rate: number | null
          name: string
          performance_status: string
          start_date: string | null
          status: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          branch_id: string
          commission_rate?: number | null
          created_at?: string
          id?: string
          management_fee_rate?: number | null
          name: string
          performance_status?: string
          start_date?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          branch_id?: string
          commission_rate?: number | null
          created_at?: string
          id?: string
          management_fee_rate?: number | null
          name?: string
          performance_status?: string
          start_date?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "executives_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "executives_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      goals: {
        Row: {
          advisor_id: string | null
          branch_id: string
          created_at: string
          executive_id: string | null
          id: string
          period_end: string
          period_start: string
          period_type: string
          realized_amount: number
          status: string
          target_amount: number
          updated_at: string
        }
        Insert: {
          advisor_id?: string | null
          branch_id: string
          created_at?: string
          executive_id?: string | null
          id?: string
          period_end: string
          period_start: string
          period_type: string
          realized_amount?: number
          status?: string
          target_amount?: number
          updated_at?: string
        }
        Update: {
          advisor_id?: string | null
          branch_id?: string
          created_at?: string
          executive_id?: string | null
          id?: string
          period_end?: string
          period_start?: string
          period_type?: string
          realized_amount?: number
          status?: string
          target_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "goals_advisor_id_fkey"
            columns: ["advisor_id"]
            isOneToOne: false
            referencedRelation: "advisors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_executive_id_fkey"
            columns: ["executive_id"]
            isOneToOne: false
            referencedRelation: "executives"
            referencedColumns: ["id"]
          },
        ]
      }
      governance_decisions: {
        Row: {
          branch_id: string | null
          created_at: string
          created_by: string | null
          decision: string
          due_date: string | null
          id: string
          next_step: string | null
          responsible_user_id: string | null
          status: string
          updated_at: string
          week_start: string
        }
        Insert: {
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          decision: string
          due_date?: string | null
          id?: string
          next_step?: string | null
          responsible_user_id?: string | null
          status?: string
          updated_at?: string
          week_start: string
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          decision?: string
          due_date?: string | null
          id?: string
          next_step?: string | null
          responsible_user_id?: string | null
          status?: string
          updated_at?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "governance_decisions_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "governance_decisions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "governance_decisions_responsible_user_id_fkey"
            columns: ["responsible_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_runs: {
        Row: {
          created_at: string
          errors: Json
          finished_at: string | null
          id: string
          kind: string
          rows_created: number
          rows_skipped: number
          rows_total: number
          rows_updated: number
          source: string
          started_at: string
          status: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          errors?: Json
          finished_at?: string | null
          id?: string
          kind?: string
          rows_created?: number
          rows_skipped?: number
          rows_total?: number
          rows_updated?: number
          source: string
          started_at?: string
          status: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          errors?: Json
          finished_at?: string | null
          id?: string
          kind?: string
          rows_created?: number
          rows_skipped?: number
          rows_total?: number
          rows_updated?: number
          source?: string
          started_at?: string
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      investor_returns: {
        Row: {
          amount: number
          branch_id: string
          competence: string
          created_at: string
          disposition: string
          id: string
          investor_id: string
          updated_at: string
        }
        Insert: {
          amount?: number
          branch_id: string
          competence: string
          created_at?: string
          disposition: string
          id?: string
          investor_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          branch_id?: string
          competence?: string
          created_at?: string
          disposition?: string
          id?: string
          investor_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "investor_returns_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "investor_returns_investor_id_fkey"
            columns: ["investor_id"]
            isOneToOne: false
            referencedRelation: "investors"
            referencedColumns: ["id"]
          },
        ]
      }
      investors: {
        Row: {
          branch_id: string
          created_at: string
          current_balance: number
          document_number: string | null
          entry_date: string | null
          full_name: string
          id: string
          invested_amount: number
          lead_id: string | null
          product_id: string | null
          status: string
          updated_at: string
        }
        Insert: {
          branch_id: string
          created_at?: string
          current_balance?: number
          document_number?: string | null
          entry_date?: string | null
          full_name: string
          id?: string
          invested_amount?: number
          lead_id?: string | null
          product_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          current_balance?: number
          document_number?: string | null
          entry_date?: string | null
          full_name?: string
          id?: string
          invested_amount?: number
          lead_id?: string | null
          product_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "investors_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "investors_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "investors_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          advisor_id: string | null
          branch_id: string
          channel: string | null
          city: string | null
          commercial_notes: string | null
          compliance_notes: string | null
          created_at: string
          declared_interest: string | null
          document_number: string | null
          estimated_capacity: string | null
          executive_id: string | null
          external_crm_id: string | null
          full_name: string
          funnel_stage: string
          id: string
          last_synced_at: string | null
          lead_status: string
          next_action: string | null
          next_action_date: string | null
          origin: string | null
          person_type: string
          potential_ticket: number | null
          product_id: string | null
          profile: string | null
          source: string | null
          state: string | null
          temperature: string
          updated_at: string
        }
        Insert: {
          advisor_id?: string | null
          branch_id: string
          channel?: string | null
          city?: string | null
          commercial_notes?: string | null
          compliance_notes?: string | null
          created_at?: string
          declared_interest?: string | null
          document_number?: string | null
          estimated_capacity?: string | null
          executive_id?: string | null
          external_crm_id?: string | null
          full_name: string
          funnel_stage?: string
          id?: string
          last_synced_at?: string | null
          lead_status?: string
          next_action?: string | null
          next_action_date?: string | null
          origin?: string | null
          person_type?: string
          potential_ticket?: number | null
          product_id?: string | null
          profile?: string | null
          source?: string | null
          state?: string | null
          temperature?: string
          updated_at?: string
        }
        Update: {
          advisor_id?: string | null
          branch_id?: string
          channel?: string | null
          city?: string | null
          commercial_notes?: string | null
          compliance_notes?: string | null
          created_at?: string
          declared_interest?: string | null
          document_number?: string | null
          estimated_capacity?: string | null
          executive_id?: string | null
          external_crm_id?: string | null
          full_name?: string
          funnel_stage?: string
          id?: string
          last_synced_at?: string | null
          lead_status?: string
          next_action?: string | null
          next_action_date?: string | null
          origin?: string | null
          person_type?: string
          potential_ticket?: number | null
          product_id?: string | null
          profile?: string | null
          source?: string | null
          state?: string | null
          temperature?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leads_advisor_id_fkey"
            columns: ["advisor_id"]
            isOneToOne: false
            referencedRelation: "advisors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_executive_id_fkey"
            columns: ["executive_id"]
            isOneToOne: false
            referencedRelation: "executives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      meetings: {
        Row: {
          completed_at: string | null
          created_at: string
          id: string
          lead_id: string | null
          notes: string | null
          opportunity_id: string | null
          scheduled_at: string | null
          status: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          id?: string
          lead_id?: string | null
          notes?: string | null
          opportunity_id?: string | null
          scheduled_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          id?: string
          lead_id?: string | null
          notes?: string | null
          opportunity_id?: string | null
          scheduled_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "meetings_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meetings_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meetings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      opportunities: {
        Row: {
          advisor_id: string | null
          branch_id: string
          created_at: string
          executive_id: string | null
          expected_close_date: string | null
          id: string
          lead_id: string
          lost_reason: string | null
          potential_value: number
          probability: number
          stage: string
          status: string
          updated_at: string
        }
        Insert: {
          advisor_id?: string | null
          branch_id: string
          created_at?: string
          executive_id?: string | null
          expected_close_date?: string | null
          id?: string
          lead_id: string
          lost_reason?: string | null
          potential_value?: number
          probability?: number
          stage?: string
          status?: string
          updated_at?: string
        }
        Update: {
          advisor_id?: string | null
          branch_id?: string
          created_at?: string
          executive_id?: string | null
          expected_close_date?: string | null
          id?: string
          lead_id?: string
          lost_reason?: string | null
          potential_value?: number
          probability?: number
          stage?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "opportunities_advisor_id_fkey"
            columns: ["advisor_id"]
            isOneToOne: false
            referencedRelation: "advisors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_executive_id_fkey"
            columns: ["executive_id"]
            isOneToOne: false
            referencedRelation: "executives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      permissions: {
        Row: {
          action: string
          allowed: boolean
          created_at: string
          id: string
          resource: string
          role_id: string
          updated_at: string
        }
        Insert: {
          action: string
          allowed?: boolean
          created_at?: string
          id?: string
          resource: string
          role_id: string
          updated_at?: string
        }
        Update: {
          action?: string
          allowed?: boolean
          created_at?: string
          id?: string
          resource?: string
          role_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          active: boolean
          code: string
          created_at: string
          id: string
          min_investment: number
          monthly_return_max: number
          monthly_return_min: number
          name: string
          term_days: number | null
          term_label: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          id?: string
          min_investment: number
          monthly_return_max: number
          monthly_return_min: number
          name: string
          term_days?: number | null
          term_label: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          id?: string
          min_investment?: number
          monthly_return_max?: number
          monthly_return_min?: number
          name?: string
          term_days?: number | null
          term_label?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          id: string
          name: string
          role_id: string
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          email: string
          id: string
          name: string
          role_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          name?: string
          role_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      proposals: {
        Row: {
          accepted_at: string | null
          created_at: string
          id: string
          lead_id: string | null
          opportunity_id: string | null
          product_id: string | null
          proposed_amount: number | null
          rejected_at: string | null
          sent_at: string | null
          status: string
          updated_at: string
        }
        Insert: {
          accepted_at?: string | null
          created_at?: string
          id?: string
          lead_id?: string | null
          opportunity_id?: string | null
          product_id?: string | null
          proposed_amount?: number | null
          rejected_at?: string | null
          sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          id?: string
          lead_id?: string | null
          opportunity_id?: string | null
          product_id?: string | null
          proposed_amount?: number | null
          rejected_at?: string | null
          sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "proposals_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      stage_probabilities: {
        Row: {
          probability: number
          stage: string
          updated_at: string
        }
        Insert: {
          probability: number
          stage: string
          updated_at?: string
        }
        Update: {
          probability?: number
          stage?: string
          updated_at?: string
        }
        Relationships: []
      }
      weekly_reports: {
        Row: {
          achievement_percentage: number | null
          below_weekly_meta: boolean
          branch_id: string
          contributions_done: number
          created_at: string
          executive_id: string | null
          id: string
          meetings_done: number
          monthly_goal: number
          notes: string | null
          open_pipeline: number
          pipeline_coverage: number | null
          qualified_leads: number
          realized_amount: number
          traffic_light_status: string
          updated_at: string
          week_end: string
          week_start: string
          weekly_target: number
          weighted_pipeline: number
        }
        Insert: {
          achievement_percentage?: number | null
          below_weekly_meta?: boolean
          branch_id: string
          contributions_done?: number
          created_at?: string
          executive_id?: string | null
          id?: string
          meetings_done?: number
          monthly_goal?: number
          notes?: string | null
          open_pipeline?: number
          pipeline_coverage?: number | null
          qualified_leads?: number
          realized_amount?: number
          traffic_light_status: string
          updated_at?: string
          week_end: string
          week_start: string
          weekly_target?: number
          weighted_pipeline?: number
        }
        Update: {
          achievement_percentage?: number | null
          below_weekly_meta?: boolean
          branch_id?: string
          contributions_done?: number
          created_at?: string
          executive_id?: string | null
          id?: string
          meetings_done?: number
          monthly_goal?: number
          notes?: string | null
          open_pipeline?: number
          pipeline_coverage?: number | null
          qualified_leads?: number
          realized_amount?: number
          traffic_light_status?: string
          updated_at?: string
          week_end?: string
          week_start?: string
          weekly_target?: number
          weighted_pipeline?: number
        }
        Relationships: [
          {
            foreignKeyName: "weekly_reports_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weekly_reports_executive_id_fkey"
            columns: ["executive_id"]
            isOneToOne: false
            referencedRelation: "executives"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      current_executive_branch_ids: { Args: never; Returns: string[] }
      current_role_name: { Args: never; Returns: string }
      is_admin: { Args: never; Returns: boolean }
      is_direction_or_admin: { Args: never; Returns: boolean }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const

