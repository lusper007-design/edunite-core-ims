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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      emis_access_grants: {
        Row: {
          created_at: string
          expires_at: string | null
          grant_id: string
          granted_by: string | null
          permission: string
          scope_id: string
          scope_type: string
          staff_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string | null
          grant_id?: string
          granted_by?: string | null
          permission: string
          scope_id?: string
          scope_type: string
          staff_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          grant_id?: string
          granted_by?: string | null
          permission?: string
          scope_id?: string
          scope_type?: string
          staff_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_access_grants_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_application_history: {
        Row: {
          actor_staff_id: string | null
          after_record: Json | null
          application_id: string
          before_record: Json | null
          created_at: string
          history_id: string
        }
        ComputedFields: never
        Insert: {
          actor_staff_id?: string | null
          after_record?: Json | null
          application_id: string
          before_record?: Json | null
          created_at?: string
          history_id?: string
        }
        Update: {
          actor_staff_id?: string | null
          after_record?: Json | null
          application_id?: string
          before_record?: Json | null
          created_at?: string
          history_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_application_history_actor_staff_id_fkey"
            columns: ["actor_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_application_history_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "emis_applications"
            referencedColumns: ["application_id"]
          },
        ]
      }
      emis_application_shares: {
        Row: {
          access_level: string
          application_id: string
          created_at: string
          staff_id: string
        }
        ComputedFields: never
        Insert: {
          access_level: string
          application_id: string
          created_at?: string
          staff_id: string
        }
        Update: {
          access_level?: string
          application_id?: string
          created_at?: string
          staff_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_application_shares_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "emis_applications"
            referencedColumns: ["application_id"]
          },
          {
            foreignKeyName: "emis_application_shares_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_applications: {
        Row: {
          applicant_name: string
          application_id: string
          application_summary: string
          client_request_id: string
          contact_email: string | null
          contact_phone: string | null
          created_at: string
          created_by_staff_id: string | null
          review_note: string | null
          status: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          applicant_name: string
          application_id?: string
          application_summary?: string
          client_request_id: string
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by_staff_id?: string | null
          review_note?: string | null
          status?: string
          updated_at?: string
          version?: number
        }
        Update: {
          applicant_name?: string
          application_id?: string
          application_summary?: string
          client_request_id?: string
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by_staff_id?: string | null
          review_note?: string | null
          status?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "emis_applications_created_by_staff_id_fkey"
            columns: ["created_by_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_appraisals: {
        Row: {
          achievements: string
          created_at: string
          development_objectives: NonNullable<Json>
          evaluation: string
          id: string
          improvement_areas: string
          objectives: NonNullable<Json>
          period_end: string
          period_label: string
          period_start: string
          rating: string | null
          staff_id: string
          status: string
          supervisor_feedback: string
          supervisor_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          achievements?: string
          created_at?: string
          development_objectives?: NonNullable<Json>
          evaluation?: string
          id?: string
          improvement_areas?: string
          objectives?: NonNullable<Json>
          period_end: string
          period_label: string
          period_start: string
          rating?: string | null
          staff_id: string
          status?: string
          supervisor_feedback?: string
          supervisor_id?: string | null
          updated_at?: string
        }
        Update: {
          achievements?: string
          created_at?: string
          development_objectives?: NonNullable<Json>
          evaluation?: string
          id?: string
          improvement_areas?: string
          objectives?: NonNullable<Json>
          period_end?: string
          period_label?: string
          period_start?: string
          rating?: string | null
          staff_id?: string
          status?: string
          supervisor_feedback?: string
          supervisor_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_appraisals_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_appraisals_supervisor_id_fkey"
            columns: ["supervisor_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_assistant_chats: {
        Row: {
          created_at: string
          id: string
          staff_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          staff_id?: string
          title?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          staff_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_assistant_chats_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_assistant_messages: {
        Row: {
          body: string
          chat_id: string
          created_at: string
          id: string
          role: string
        }
        ComputedFields: never
        Insert: {
          body: string
          chat_id: string
          created_at?: string
          id?: string
          role: string
        }
        Update: {
          body?: string
          chat_id?: string
          created_at?: string
          id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_assistant_messages_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "emis_assistant_chats"
            referencedColumns: ["id"]
          },
        ]
      }
      emis_attendance_config: {
        Row: {
          config_id: string
          enable_gps_monitoring: boolean
          enable_knock_off: boolean
          knock_off_minutes: number
          org_timezone: string
          updated_at: string
          updated_by: string | null
          working_end: string
          working_start: string
        }
        ComputedFields: never
        Insert: {
          config_id?: string
          enable_gps_monitoring?: boolean
          enable_knock_off?: boolean
          knock_off_minutes?: number
          org_timezone?: string
          updated_at?: string
          updated_by?: string | null
          working_end?: string
          working_start?: string
        }
        Update: {
          config_id?: string
          enable_gps_monitoring?: boolean
          enable_knock_off?: boolean
          knock_off_minutes?: number
          org_timezone?: string
          updated_at?: string
          updated_by?: string | null
          working_end?: string
          working_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_attendance_config_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_attendance_corrections: {
        Row: {
          adjusted_by: string
          attendance_id: string | null
          correction_id: string
          created_at: string
          field_changed: string
          new_value: string
          old_value: string
          reason: string
          session_id: string | null
          staff_id: string
        }
        ComputedFields: never
        Insert: {
          adjusted_by: string
          attendance_id?: string | null
          correction_id?: string
          created_at?: string
          field_changed: string
          new_value?: string
          old_value?: string
          reason: string
          session_id?: string | null
          staff_id: string
        }
        Update: {
          adjusted_by?: string
          attendance_id?: string | null
          correction_id?: string
          created_at?: string
          field_changed?: string
          new_value?: string
          old_value?: string
          reason?: string
          session_id?: string | null
          staff_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_attendance_corrections_adjusted_by_fkey"
            columns: ["adjusted_by"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_attendance_corrections_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_attendance_exceptions: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          description: string
          end_at: string
          exception_id: string
          exception_type: string
          session_id: string | null
          staff_id: string
          start_at: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          description?: string
          end_at: string
          exception_id?: string
          exception_type: string
          session_id?: string | null
          staff_id: string
          start_at?: string
          status?: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          description?: string
          end_at?: string
          exception_id?: string
          exception_type?: string
          session_id?: string | null
          staff_id?: string
          start_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_attendance_exceptions_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_attendance_exceptions_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "emis_attendance_sessions"
            referencedColumns: ["session_id"]
          },
          {
            foreignKeyName: "emis_attendance_exceptions_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_attendance_location_events: {
        Row: {
          accuracy_m: number | null
          created_at: string
          device_note: string
          event_id: string
          event_type: string
          inside: boolean | null
          lat: number | null
          lng: number | null
          session_id: string
          staff_id: string
        }
        ComputedFields: never
        Insert: {
          accuracy_m?: number | null
          created_at?: string
          device_note?: string
          event_id?: string
          event_type: string
          inside?: boolean | null
          lat?: number | null
          lng?: number | null
          session_id: string
          staff_id: string
        }
        Update: {
          accuracy_m?: number | null
          created_at?: string
          device_note?: string
          event_id?: string
          event_type?: string
          inside?: boolean | null
          lat?: number | null
          lng?: number | null
          session_id?: string
          staff_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_attendance_location_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "emis_attendance_sessions"
            referencedColumns: ["session_id"]
          },
          {
            foreignKeyName: "emis_attendance_location_events_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_attendance_records: {
        Row: {
          attendance_action: string | null
          attendance_date: string
          attendance_id: string
          created_at: string
          gps_latitude: number | null
          gps_longitude: number | null
          qr_location_id: string | null
          record_type: string
          recorded_by_staff_id: string | null
          signature_data: string | null
          source_note: string
          staff_id: string | null
          status: string
          time_in: string | null
          time_out: string | null
        }
        ComputedFields: never
        Insert: {
          attendance_action?: string | null
          attendance_date: string
          attendance_id?: string
          created_at?: string
          gps_latitude?: number | null
          gps_longitude?: number | null
          qr_location_id?: string | null
          record_type: string
          recorded_by_staff_id?: string | null
          signature_data?: string | null
          source_note?: string
          staff_id?: string | null
          status?: string
          time_in?: string | null
          time_out?: string | null
        }
        Update: {
          attendance_action?: string | null
          attendance_date?: string
          attendance_id?: string
          created_at?: string
          gps_latitude?: number | null
          gps_longitude?: number | null
          qr_location_id?: string | null
          record_type?: string
          recorded_by_staff_id?: string | null
          signature_data?: string | null
          source_note?: string
          staff_id?: string | null
          status?: string
          time_in?: string | null
          time_out?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "emis_attendance_records_qr_location_id_fkey"
            columns: ["qr_location_id"]
            isOneToOne: false
            referencedRelation: "emis_qr_locations"
            referencedColumns: ["location_id"]
          },
          {
            foreignKeyName: "emis_attendance_records_recorded_by_staff_id_fkey"
            columns: ["recorded_by_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_attendance_records_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_attendance_sessions: {
        Row: {
          absence_started_at: string | null
          check_in_at: string
          check_out_at: string | null
          created_at: string
          exception_id: string | null
          knock_off_at: string | null
          last_heartbeat_at: string | null
          last_inside: boolean
          last_lat: number | null
          last_lng: number | null
          location_id: string
          qr_event_id: string | null
          session_id: string
          staff_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          absence_started_at?: string | null
          check_in_at?: string
          check_out_at?: string | null
          created_at?: string
          exception_id?: string | null
          knock_off_at?: string | null
          last_heartbeat_at?: string | null
          last_inside?: boolean
          last_lat?: number | null
          last_lng?: number | null
          location_id: string
          qr_event_id?: string | null
          session_id?: string
          staff_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          absence_started_at?: string | null
          check_in_at?: string
          check_out_at?: string | null
          created_at?: string
          exception_id?: string | null
          knock_off_at?: string | null
          last_heartbeat_at?: string | null
          last_inside?: boolean
          last_lat?: number | null
          last_lng?: number | null
          location_id?: string
          qr_event_id?: string | null
          session_id?: string
          staff_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_attendance_sessions_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "emis_qr_locations"
            referencedColumns: ["location_id"]
          },
          {
            foreignKeyName: "emis_attendance_sessions_qr_event_id_fkey"
            columns: ["qr_event_id"]
            isOneToOne: false
            referencedRelation: "emis_qr_attendance_events"
            referencedColumns: ["event_id"]
          },
          {
            foreignKeyName: "emis_attendance_sessions_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_budget_revisions: {
        Row: {
          budget_id: string
          id: string
          new_limit: number
          previous_limit: number
          reason: string
          revised_at: string
          revised_by_staff_id: string | null
        }
        ComputedFields: never
        Insert: {
          budget_id: string
          id?: string
          new_limit?: number
          previous_limit?: number
          reason?: string
          revised_at?: string
          revised_by_staff_id?: string | null
        }
        Update: {
          budget_id?: string
          id?: string
          new_limit?: number
          previous_limit?: number
          reason?: string
          revised_at?: string
          revised_by_staff_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "emis_budget_revisions_budget_id_fkey"
            columns: ["budget_id"]
            isOneToOne: false
            referencedRelation: "emis_budgets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "emis_budget_revisions_revised_by_staff_id_fkey"
            columns: ["revised_by_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_budgets: {
        Row: {
          approved_at: string | null
          approved_by_staff_id: string | null
          approved_limit: number
          category: string
          created_at: string
          currency: string
          department_code: string | null
          fiscal_year: string
          id: string
          notes: string
          project_code: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by_staff_id?: string | null
          approved_limit?: number
          category?: string
          created_at?: string
          currency?: string
          department_code?: string | null
          fiscal_year: string
          id?: string
          notes?: string
          project_code?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by_staff_id?: string | null
          approved_limit?: number
          category?: string
          created_at?: string
          currency?: string
          department_code?: string | null
          fiscal_year?: string
          id?: string
          notes?: string
          project_code?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_budgets_approved_by_staff_id_fkey"
            columns: ["approved_by_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_content_deliverables: {
        Row: {
          assigned_to_staff_id: string | null
          client_request_id: string
          content_id: string
          created_at: string
          deliverable_id: string
          deliverable_type: string
          language: string | null
          output_version: number | null
          source_version: number
          status: string
          updated_at: string
          work_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_to_staff_id?: string | null
          client_request_id: string
          content_id: string
          created_at?: string
          deliverable_id?: string
          deliverable_type: string
          language?: string | null
          output_version?: number | null
          source_version: number
          status?: string
          updated_at?: string
          work_id: string
        }
        Update: {
          assigned_to_staff_id?: string | null
          client_request_id?: string
          content_id?: string
          created_at?: string
          deliverable_id?: string
          deliverable_type?: string
          language?: string | null
          output_version?: number | null
          source_version?: number
          status?: string
          updated_at?: string
          work_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_content_deliverables_assigned_to_staff_id_fkey"
            columns: ["assigned_to_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_content_deliverables_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "emis_content_items"
            referencedColumns: ["content_id"]
          },
          {
            foreignKeyName: "emis_content_deliverables_work_id_fkey"
            columns: ["work_id"]
            isOneToOne: true
            referencedRelation: "emis_work_items"
            referencedColumns: ["work_id"]
          },
        ]
      }
      emis_content_items: {
        Row: {
          client_request_id: string
          content_id: string
          content_type: string
          created_at: string
          release_evidence: string | null
          requested_by_staff_id: string | null
          source_description: string
          source_version: number
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_request_id: string
          content_id?: string
          content_type: string
          created_at?: string
          release_evidence?: string | null
          requested_by_staff_id?: string | null
          source_description?: string
          source_version?: number
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          client_request_id?: string
          content_id?: string
          content_type?: string
          created_at?: string
          release_evidence?: string | null
          requested_by_staff_id?: string | null
          source_description?: string
          source_version?: number
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_content_items_requested_by_staff_id_fkey"
            columns: ["requested_by_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_contracts: {
        Row: {
          contract_number: string
          contract_type: string
          created_at: string
          document_name: string | null
          document_url: string | null
          end_date: string | null
          id: string
          notes: string
          renewed_from_id: string | null
          signed_at: string | null
          staff_id: string
          start_date: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contract_number: string
          contract_type: string
          created_at?: string
          document_name?: string | null
          document_url?: string | null
          end_date?: string | null
          id?: string
          notes?: string
          renewed_from_id?: string | null
          signed_at?: string | null
          staff_id: string
          start_date: string
          status?: string
          updated_at?: string
        }
        Update: {
          contract_number?: string
          contract_type?: string
          created_at?: string
          document_name?: string | null
          document_url?: string | null
          end_date?: string | null
          id?: string
          notes?: string
          renewed_from_id?: string | null
          signed_at?: string | null
          staff_id?: string
          start_date?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_contracts_renewed_from_id_fkey"
            columns: ["renewed_from_id"]
            isOneToOne: false
            referencedRelation: "emis_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "emis_contracts_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_cross_dept_requests: {
        Row: {
          amount: number | null
          assigned_reviewer: string | null
          cfo_comments: string | null
          comments: NonNullable<Json>
          completed_at: string | null
          created_at: string
          created_by_staff_id: string | null
          currency: string | null
          description: string | null
          due_date: string | null
          ed_decided_by_staff_id: string | null
          ed_decision: string | null
          ed_decision_at: string | null
          ed_feedback: string | null
          forwarded_to_ed_at: string | null
          id: string
          invoice_feedback: string | null
          invoice_feedback_at: string | null
          invoice_reference: string | null
          invoice_request_instructions: string | null
          invoice_requested_at: string | null
          invoice_requested_by_staff_id: string | null
          invoice_storage_path: string | null
          invoice_submitted_at: string | null
          original_reference: string | null
          originating_department_code: string
          parent_request_id: string | null
          priority: string
          receiving_department_code: string
          reference: string
          rejection_reason: string | null
          request_category: string | null
          requesting_employee: string | null
          required_completion_date: string | null
          responsible_officer: string | null
          signature_hash: string | null
          signature_image: string | null
          signature_name: string | null
          signature_provider: string | null
          signature_reference: string | null
          signature_title: string | null
          signed_at: string | null
          signed_by_staff_id: string | null
          status: string
          supporting_docs: NonNullable<Json>
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          assigned_reviewer?: string | null
          cfo_comments?: string | null
          comments?: NonNullable<Json>
          completed_at?: string | null
          created_at?: string
          created_by_staff_id?: string | null
          currency?: string | null
          description?: string | null
          due_date?: string | null
          ed_decided_by_staff_id?: string | null
          ed_decision?: string | null
          ed_decision_at?: string | null
          ed_feedback?: string | null
          forwarded_to_ed_at?: string | null
          id?: string
          invoice_feedback?: string | null
          invoice_feedback_at?: string | null
          invoice_reference?: string | null
          invoice_request_instructions?: string | null
          invoice_requested_at?: string | null
          invoice_requested_by_staff_id?: string | null
          invoice_storage_path?: string | null
          invoice_submitted_at?: string | null
          original_reference?: string | null
          originating_department_code: string
          parent_request_id?: string | null
          priority?: string
          receiving_department_code: string
          reference: string
          rejection_reason?: string | null
          request_category?: string | null
          requesting_employee?: string | null
          required_completion_date?: string | null
          responsible_officer?: string | null
          signature_hash?: string | null
          signature_image?: string | null
          signature_name?: string | null
          signature_provider?: string | null
          signature_reference?: string | null
          signature_title?: string | null
          signed_at?: string | null
          signed_by_staff_id?: string | null
          status?: string
          supporting_docs?: NonNullable<Json>
          title: string
          updated_at?: string
        }
        Update: {
          amount?: number | null
          assigned_reviewer?: string | null
          cfo_comments?: string | null
          comments?: NonNullable<Json>
          completed_at?: string | null
          created_at?: string
          created_by_staff_id?: string | null
          currency?: string | null
          description?: string | null
          due_date?: string | null
          ed_decided_by_staff_id?: string | null
          ed_decision?: string | null
          ed_decision_at?: string | null
          ed_feedback?: string | null
          forwarded_to_ed_at?: string | null
          id?: string
          invoice_feedback?: string | null
          invoice_feedback_at?: string | null
          invoice_reference?: string | null
          invoice_request_instructions?: string | null
          invoice_requested_at?: string | null
          invoice_requested_by_staff_id?: string | null
          invoice_storage_path?: string | null
          invoice_submitted_at?: string | null
          original_reference?: string | null
          originating_department_code?: string
          parent_request_id?: string | null
          priority?: string
          receiving_department_code?: string
          reference?: string
          rejection_reason?: string | null
          request_category?: string | null
          requesting_employee?: string | null
          required_completion_date?: string | null
          responsible_officer?: string | null
          signature_hash?: string | null
          signature_image?: string | null
          signature_name?: string | null
          signature_provider?: string | null
          signature_reference?: string | null
          signature_title?: string | null
          signed_at?: string | null
          signed_by_staff_id?: string | null
          status?: string
          supporting_docs?: NonNullable<Json>
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_cross_dept_parent_fk"
            columns: ["parent_request_id"]
            isOneToOne: false
            referencedRelation: "emis_cross_dept_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      emis_departments: {
        Row: {
          code: string
          created_at: string
          description: string
          effective_date: string | null
          lead_staff_id: string | null
          name: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description?: string
          effective_date?: string | null
          lead_staff_id?: string | null
          name: string
          status?: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string
          effective_date?: string | null
          lead_staff_id?: string | null
          name?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_departments_lead_staff_id_fkey"
            columns: ["lead_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_development_plans: {
        Row: {
          created_at: string
          id: string
          objectives: NonNullable<Json>
          staff_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          objectives?: NonNullable<Json>
          staff_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          objectives?: NonNullable<Json>
          staff_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_development_plans_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: true
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_document_signatures: {
        Row: {
          decision: string | null
          document_hash: string | null
          id: string
          provider: string
          provider_reference: string | null
          record_id: string
          record_reference: string | null
          record_type: string
          signature_image: string
          signature_type: string
          signed_at: string
          signer_name: string
          signer_staff_id: string
          signer_title: string | null
        }
        ComputedFields: never
        Insert: {
          decision?: string | null
          document_hash?: string | null
          id?: string
          provider?: string
          provider_reference?: string | null
          record_id: string
          record_reference?: string | null
          record_type: string
          signature_image: string
          signature_type?: string
          signed_at?: string
          signer_name: string
          signer_staff_id: string
          signer_title?: string | null
        }
        Update: {
          decision?: string | null
          document_hash?: string | null
          id?: string
          provider?: string
          provider_reference?: string | null
          record_id?: string
          record_reference?: string | null
          record_type?: string
          signature_image?: string
          signature_type?: string
          signed_at?: string
          signer_name?: string
          signer_staff_id?: string
          signer_title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "emis_document_signatures_signer_staff_id_fkey"
            columns: ["signer_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_email_delivery_log: {
        Row: {
          category: string
          created_at: string
          error: string | null
          id: string
          provider_message_id: string | null
          recipient: string
          related_ref: string | null
          status: string
          subject: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          error?: string | null
          id?: string
          provider_message_id?: string | null
          recipient: string
          related_ref?: string | null
          status?: string
          subject: string
        }
        Update: {
          category?: string
          created_at?: string
          error?: string | null
          id?: string
          provider_message_id?: string | null
          recipient?: string
          related_ref?: string | null
          status?: string
          subject?: string
        }
        Relationships: []
      }
      emis_enrollment_decisions: {
        Row: {
          application_id: string
          created_at: string
          decided_by_staff_id: string | null
          decision: string
          decision_id: string
          idempotency_key: string
          reason: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          created_at?: string
          decided_by_staff_id?: string | null
          decision: string
          decision_id?: string
          idempotency_key: string
          reason: string
        }
        Update: {
          application_id?: string
          created_at?: string
          decided_by_staff_id?: string | null
          decision?: string
          decision_id?: string
          idempotency_key?: string
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_enrollment_decisions_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: true
            referencedRelation: "emis_applications"
            referencedColumns: ["application_id"]
          },
          {
            foreignKeyName: "emis_enrollment_decisions_decided_by_staff_id_fkey"
            columns: ["decided_by_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_enterprise_history: {
        Row: {
          actor_staff_id: string | null
          after_record: Json | null
          before_record: Json | null
          created_at: string
          history_id: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          actor_staff_id?: string | null
          after_record?: Json | null
          before_record?: Json | null
          created_at?: string
          history_id?: string
          request_id: string
        }
        Update: {
          actor_staff_id?: string | null
          after_record?: Json | null
          before_record?: Json | null
          created_at?: string
          history_id?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_enterprise_history_actor_staff_id_fkey"
            columns: ["actor_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_enterprise_history_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "emis_enterprise_requests"
            referencedColumns: ["request_id"]
          },
        ]
      }
      emis_enterprise_requests: {
        Row: {
          assigned_to_staff_id: string | null
          client_request_id: string
          created_at: string
          created_by_staff_id: string | null
          delivery_acknowledged_at: string | null
          delivery_evidence_ref: string | null
          financial_status: string
          fulfilment_status: string
          linked_financial_request_id: string | null
          request_details: string
          request_id: string
          request_source: string
          request_title: string
          request_type: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          assigned_to_staff_id?: string | null
          client_request_id: string
          created_at?: string
          created_by_staff_id?: string | null
          delivery_acknowledged_at?: string | null
          delivery_evidence_ref?: string | null
          financial_status?: string
          fulfilment_status?: string
          linked_financial_request_id?: string | null
          request_details?: string
          request_id?: string
          request_source: string
          request_title: string
          request_type?: string
          updated_at?: string
          version?: number
        }
        Update: {
          assigned_to_staff_id?: string | null
          client_request_id?: string
          created_at?: string
          created_by_staff_id?: string | null
          delivery_acknowledged_at?: string | null
          delivery_evidence_ref?: string | null
          financial_status?: string
          fulfilment_status?: string
          linked_financial_request_id?: string | null
          request_details?: string
          request_id?: string
          request_source?: string
          request_title?: string
          request_type?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "emis_enterprise_requests_assigned_to_staff_id_fkey"
            columns: ["assigned_to_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_enterprise_requests_created_by_staff_id_fkey"
            columns: ["created_by_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_enterprise_requests_linked_financial_request_id_fkey"
            columns: ["linked_financial_request_id"]
            isOneToOne: false
            referencedRelation: "emis_financial_requests"
            referencedColumns: ["request_id"]
          },
        ]
      }
      emis_executive_actions: {
        Row: {
          assigned_by_staff_id: string
          assigned_to_staff_id: string
          created_at: string
          description: string
          due_at: string | null
          executive_report_id: string
          id: string
          resolution_note: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_by_staff_id: string
          assigned_to_staff_id: string
          created_at?: string
          description: string
          due_at?: string | null
          executive_report_id: string
          id?: string
          resolution_note?: string
          status?: string
          updated_at?: string
        }
        Update: {
          assigned_by_staff_id?: string
          assigned_to_staff_id?: string
          created_at?: string
          description?: string
          due_at?: string | null
          executive_report_id?: string
          id?: string
          resolution_note?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_executive_actions_assigned_by_staff_id_fkey"
            columns: ["assigned_by_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_executive_actions_assigned_to_staff_id_fkey"
            columns: ["assigned_to_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_executive_actions_executive_report_id_fkey"
            columns: ["executive_report_id"]
            isOneToOne: false
            referencedRelation: "emis_executive_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      emis_executive_decisions: {
        Row: {
          assigned_to_staff_id: string
          created_at: string
          date_issued: string
          department_code: string | null
          description: string
          id: string
          implementation_deadline: string | null
          issued_by_staff_id: string
          priority: string
          progress_updates: NonNullable<Json>
          reference: string
          status: string
          supporting_documents: NonNullable<Json>
          title: string
          updated_at: string
          verification_note: string
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to_staff_id: string
          created_at?: string
          date_issued?: string
          department_code?: string | null
          description?: string
          id?: string
          implementation_deadline?: string | null
          issued_by_staff_id: string
          priority?: string
          progress_updates?: NonNullable<Json>
          reference: string
          status?: string
          supporting_documents?: NonNullable<Json>
          title: string
          updated_at?: string
          verification_note?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          assigned_to_staff_id?: string
          created_at?: string
          date_issued?: string
          department_code?: string | null
          description?: string
          id?: string
          implementation_deadline?: string | null
          issued_by_staff_id?: string
          priority?: string
          progress_updates?: NonNullable<Json>
          reference?: string
          status?: string
          supporting_documents?: NonNullable<Json>
          title?: string
          updated_at?: string
          verification_note?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "emis_executive_decisions_assigned_to_staff_id_fkey"
            columns: ["assigned_to_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_executive_decisions_issued_by_staff_id_fkey"
            columns: ["issued_by_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_executive_reports: {
        Row: {
          attachments: NonNullable<Json>
          author_staff_id: string
          challenges: string
          created_at: string
          department_code: string
          executive_summary: string
          feedback: string
          id: string
          key_achievements: string
          period_label: string
          recipient_staff_id: string
          reference: string
          resource_needs: string
          reviewed_at: string | null
          reviewed_by: string | null
          signature_hash: string | null
          signature_image: string | null
          signature_name: string | null
          signature_provider: string | null
          signature_reference: string | null
          signature_title: string | null
          signed_at: string | null
          signed_by_staff_id: string | null
          source_report_ids: NonNullable<Json>
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          author_staff_id: string
          challenges?: string
          created_at?: string
          department_code: string
          executive_summary: string
          feedback?: string
          id?: string
          key_achievements?: string
          period_label: string
          recipient_staff_id: string
          reference: string
          resource_needs?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          signature_hash?: string | null
          signature_image?: string | null
          signature_name?: string | null
          signature_provider?: string | null
          signature_reference?: string | null
          signature_title?: string | null
          signed_at?: string | null
          signed_by_staff_id?: string | null
          source_report_ids?: NonNullable<Json>
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          attachments?: NonNullable<Json>
          author_staff_id?: string
          challenges?: string
          created_at?: string
          department_code?: string
          executive_summary?: string
          feedback?: string
          id?: string
          key_achievements?: string
          period_label?: string
          recipient_staff_id?: string
          reference?: string
          resource_needs?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          signature_hash?: string | null
          signature_image?: string | null
          signature_name?: string | null
          signature_provider?: string | null
          signature_reference?: string | null
          signature_title?: string | null
          signed_at?: string | null
          signed_by_staff_id?: string | null
          source_report_ids?: NonNullable<Json>
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_executive_reports_author_staff_id_fkey"
            columns: ["author_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_executive_reports_recipient_staff_id_fkey"
            columns: ["recipient_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_executive_reports_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_exits: {
        Row: {
          asset_clearance_status: string
          created_at: string
          exit_interview: NonNullable<Json>
          exit_type: string
          final_clearance_date: string | null
          final_clearance_status: string
          id: string
          last_working_date: string | null
          outstanding_responsibilities: string
          reason: string
          staff_id: string
          submission_date: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          asset_clearance_status?: string
          created_at?: string
          exit_interview?: NonNullable<Json>
          exit_type: string
          final_clearance_date?: string | null
          final_clearance_status?: string
          id?: string
          last_working_date?: string | null
          outstanding_responsibilities?: string
          reason?: string
          staff_id: string
          submission_date?: string
          updated_at?: string
        }
        Update: {
          asset_clearance_status?: string
          created_at?: string
          exit_interview?: NonNullable<Json>
          exit_type?: string
          final_clearance_date?: string | null
          final_clearance_status?: string
          id?: string
          last_working_date?: string | null
          outstanding_responsibilities?: string
          reason?: string
          staff_id?: string
          submission_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_exits_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_expenditures: {
        Row: {
          amount: number
          created_at: string
          currency: string
          department_code: string | null
          description: string
          expense_category: string
          id: string
          linked_requisition_id: string | null
          payment_method: string
          payment_reference: string
          project_code: string | null
          responsible_staff_id: string | null
          status: string
          supporting_documents: NonNullable<Json>
          transaction_date: string
          transaction_ref: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          currency?: string
          department_code?: string | null
          description?: string
          expense_category?: string
          id?: string
          linked_requisition_id?: string | null
          payment_method?: string
          payment_reference?: string
          project_code?: string | null
          responsible_staff_id?: string | null
          status?: string
          supporting_documents?: NonNullable<Json>
          transaction_date?: string
          transaction_ref: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          department_code?: string | null
          description?: string
          expense_category?: string
          id?: string
          linked_requisition_id?: string | null
          payment_method?: string
          payment_reference?: string
          project_code?: string | null
          responsible_staff_id?: string | null
          status?: string
          supporting_documents?: NonNullable<Json>
          transaction_date?: string
          transaction_ref?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_expenditures_responsible_staff_id_fkey"
            columns: ["responsible_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_field_coordinator_reports: {
        Row: {
          achievements: string | null
          activities_conducted: string | null
          attachments: NonNullable<Json>
          challenges: string | null
          community: string | null
          created_at: string
          created_by: string
          district: string | null
          intended_recipient_staff_id: string | null
          meal_indicator_ref: string | null
          participants_reached: number | null
          programme_ref: string | null
          recommendations: string | null
          record_id: string
          reference: string
          region_scope: string | null
          related_issues: NonNullable<Json>
          related_stories: NonNullable<Json>
          related_training: NonNullable<Json>
          report_type: string
          reporting_period: string | null
          review_feedback: string | null
          reviewed_at: string | null
          reviewer_staff_id: string | null
          staff_id: string | null
          status: string
          submitted_at: string | null
          summary: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          achievements?: string | null
          activities_conducted?: string | null
          attachments?: NonNullable<Json>
          challenges?: string | null
          community?: string | null
          created_at?: string
          created_by: string
          district?: string | null
          intended_recipient_staff_id?: string | null
          meal_indicator_ref?: string | null
          participants_reached?: number | null
          programme_ref?: string | null
          recommendations?: string | null
          record_id?: string
          reference: string
          region_scope?: string | null
          related_issues?: NonNullable<Json>
          related_stories?: NonNullable<Json>
          related_training?: NonNullable<Json>
          report_type?: string
          reporting_period?: string | null
          review_feedback?: string | null
          reviewed_at?: string | null
          reviewer_staff_id?: string | null
          staff_id?: string | null
          status?: string
          submitted_at?: string | null
          summary?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          achievements?: string | null
          activities_conducted?: string | null
          attachments?: NonNullable<Json>
          challenges?: string | null
          community?: string | null
          created_at?: string
          created_by?: string
          district?: string | null
          intended_recipient_staff_id?: string | null
          meal_indicator_ref?: string | null
          participants_reached?: number | null
          programme_ref?: string | null
          recommendations?: string | null
          record_id?: string
          reference?: string
          region_scope?: string | null
          related_issues?: NonNullable<Json>
          related_stories?: NonNullable<Json>
          related_training?: NonNullable<Json>
          report_type?: string
          reporting_period?: string | null
          review_feedback?: string | null
          reviewed_at?: string | null
          reviewer_staff_id?: string | null
          staff_id?: string | null
          status?: string
          submitted_at?: string | null
          summary?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_field_coordinator_reports_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_field_corrected_issues: {
        Row: {
          action_deadline: string | null
          attachments: NonNullable<Json>
          community: string | null
          corrected_by: string | null
          corrective_action: string | null
          created_at: string
          created_by: string
          date_corrected: string | null
          date_identified: string | null
          district: string | null
          issue_description: string | null
          outcome: string | null
          progress: string | null
          record_id: string
          reference: string
          region: string | null
          responsible_person: string | null
          staff_id: string | null
          status: string
          title: string
          updated_at: string
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          action_deadline?: string | null
          attachments?: NonNullable<Json>
          community?: string | null
          corrected_by?: string | null
          corrective_action?: string | null
          created_at?: string
          created_by: string
          date_corrected?: string | null
          date_identified?: string | null
          district?: string | null
          issue_description?: string | null
          outcome?: string | null
          progress?: string | null
          record_id?: string
          reference: string
          region?: string | null
          responsible_person?: string | null
          staff_id?: string | null
          status?: string
          title: string
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          action_deadline?: string | null
          attachments?: NonNullable<Json>
          community?: string | null
          corrected_by?: string | null
          corrective_action?: string | null
          created_at?: string
          created_by?: string
          date_corrected?: string | null
          date_identified?: string | null
          district?: string | null
          issue_description?: string | null
          outcome?: string | null
          progress?: string | null
          record_id?: string
          reference?: string
          region?: string | null
          responsible_person?: string | null
          staff_id?: string | null
          status?: string
          title?: string
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "emis_field_corrected_issues_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_field_meal_links: {
        Row: {
          created_at: string
          created_by: string
          link_id: string
          meal_indicator_ref: string | null
          notes: string | null
          programme_ref: string | null
          record_id: string
          record_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          link_id?: string
          meal_indicator_ref?: string | null
          notes?: string | null
          programme_ref?: string | null
          record_id: string
          record_type: string
        }
        Update: {
          created_at?: string
          created_by?: string
          link_id?: string
          meal_indicator_ref?: string | null
          notes?: string | null
          programme_ref?: string | null
          record_id?: string
          record_type?: string
        }
        Relationships: []
      }
      emis_field_messages: {
        Row: {
          attachments: NonNullable<Json>
          body: string
          created_at: string
          created_by: string
          message_id: string
          parent_message_id: string | null
          read_at: string | null
          recipient_staff_id: string | null
          sender_staff_id: string | null
          sent_at: string | null
          status: string
          subject: string | null
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          body?: string
          created_at?: string
          created_by: string
          message_id?: string
          parent_message_id?: string | null
          read_at?: string | null
          recipient_staff_id?: string | null
          sender_staff_id?: string | null
          sent_at?: string | null
          status?: string
          subject?: string | null
        }
        Update: {
          attachments?: NonNullable<Json>
          body?: string
          created_at?: string
          created_by?: string
          message_id?: string
          parent_message_id?: string | null
          read_at?: string | null
          recipient_staff_id?: string | null
          sender_staff_id?: string | null
          sent_at?: string | null
          status?: string
          subject?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "emis_field_messages_parent_message_id_fkey"
            columns: ["parent_message_id"]
            isOneToOne: false
            referencedRelation: "emis_field_messages"
            referencedColumns: ["message_id"]
          },
        ]
      }
      emis_field_regional_assignments: {
        Row: {
          assignment_deadline: string | null
          assignment_id: string
          community: string | null
          created_at: string
          created_by: string
          district: string | null
          field_assignment: string
          notes: string | null
          reference: string
          region: string
          responsible_trainer_name: string | null
          responsible_trainer_staff_id: string | null
          status: string
          training_location: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignment_deadline?: string | null
          assignment_id?: string
          community?: string | null
          created_at?: string
          created_by: string
          district?: string | null
          field_assignment?: string
          notes?: string | null
          reference: string
          region?: string
          responsible_trainer_name?: string | null
          responsible_trainer_staff_id?: string | null
          status?: string
          training_location?: string | null
          updated_at?: string
        }
        Update: {
          assignment_deadline?: string | null
          assignment_id?: string
          community?: string | null
          created_at?: string
          created_by?: string
          district?: string | null
          field_assignment?: string
          notes?: string | null
          reference?: string
          region?: string
          responsible_trainer_name?: string | null
          responsible_trainer_staff_id?: string | null
          status?: string
          training_location?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_field_regional_assignmen_responsible_trainer_staff_id_fkey"
            columns: ["responsible_trainer_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_field_report_reviews: {
        Row: {
          action: string
          created_at: string
          created_by: string
          feedback: string | null
          report_id: string
          review_id: string
          reviewer_staff_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          created_by: string
          feedback?: string | null
          report_id: string
          review_id?: string
          reviewer_staff_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          created_by?: string
          feedback?: string | null
          report_id?: string
          review_id?: string
          reviewer_staff_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "emis_field_report_reviews_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "emis_field_coordinator_reports"
            referencedColumns: ["record_id"]
          },
        ]
      }
      emis_field_success_stories: {
        Row: {
          attachments: NonNullable<Json>
          background: string | null
          collection_date: string | null
          community: string | null
          consent_notes: string | null
          consent_status: string
          created_at: string
          created_by: string
          description: string | null
          intervention: string | null
          outcomes: string | null
          programme: string | null
          record_id: string
          recorded_by: string | null
          reference: string
          region: string | null
          results: string | null
          staff_id: string | null
          status: string
          submitted_at: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          background?: string | null
          collection_date?: string | null
          community?: string | null
          consent_notes?: string | null
          consent_status?: string
          created_at?: string
          created_by: string
          description?: string | null
          intervention?: string | null
          outcomes?: string | null
          programme?: string | null
          record_id?: string
          recorded_by?: string | null
          reference: string
          region?: string | null
          results?: string | null
          staff_id?: string | null
          status?: string
          submitted_at?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          attachments?: NonNullable<Json>
          background?: string | null
          collection_date?: string | null
          community?: string | null
          consent_notes?: string | null
          consent_status?: string
          created_at?: string
          created_by?: string
          description?: string | null
          intervention?: string | null
          outcomes?: string | null
          programme?: string | null
          record_id?: string
          recorded_by?: string | null
          reference?: string
          region?: string | null
          results?: string | null
          staff_id?: string | null
          status?: string
          submitted_at?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_field_success_stories_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_field_training_sessions: {
        Row: {
          attachments: NonNullable<Json>
          attendance: number | null
          category: string | null
          community: string | null
          created_at: string
          created_by: string
          description: string | null
          district: string | null
          facilitator: string | null
          outcomes: string | null
          participants: number | null
          record_id: string
          reference: string
          region: string | null
          staff_id: string | null
          status: string
          submitted_at: string | null
          title: string
          topic: string | null
          trainer_name: string | null
          training_date: string | null
          training_location: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          attendance?: number | null
          category?: string | null
          community?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          district?: string | null
          facilitator?: string | null
          outcomes?: string | null
          participants?: number | null
          record_id?: string
          reference: string
          region?: string | null
          staff_id?: string | null
          status?: string
          submitted_at?: string | null
          title: string
          topic?: string | null
          trainer_name?: string | null
          training_date?: string | null
          training_location?: string | null
          updated_at?: string
        }
        Update: {
          attachments?: NonNullable<Json>
          attendance?: number | null
          category?: string | null
          community?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          district?: string | null
          facilitator?: string | null
          outcomes?: string | null
          participants?: number | null
          record_id?: string
          reference?: string
          region?: string | null
          staff_id?: string | null
          status?: string
          submitted_at?: string | null
          title?: string
          topic?: string | null
          trainer_name?: string | null
          training_date?: string | null
          training_location?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_field_training_sessions_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_finance_payments: {
        Row: {
          amount: number
          confirmed_at: string | null
          confirmed_by_staff_id: string | null
          created_at: string
          currency: string
          id: string
          notes: string
          payee: string
          payment_date: string | null
          payment_method: string
          payment_ref: string
          payment_reference: string
          receipt_name: string | null
          receipt_storage_path: string | null
          requisition_id: string | null
          status: string
          updated_at: string
          voucher_ref: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          confirmed_at?: string | null
          confirmed_by_staff_id?: string | null
          created_at?: string
          currency?: string
          id?: string
          notes?: string
          payee?: string
          payment_date?: string | null
          payment_method?: string
          payment_ref: string
          payment_reference?: string
          receipt_name?: string | null
          receipt_storage_path?: string | null
          requisition_id?: string | null
          status?: string
          updated_at?: string
          voucher_ref?: string
        }
        Update: {
          amount?: number
          confirmed_at?: string | null
          confirmed_by_staff_id?: string | null
          created_at?: string
          currency?: string
          id?: string
          notes?: string
          payee?: string
          payment_date?: string | null
          payment_method?: string
          payment_ref?: string
          payment_reference?: string
          receipt_name?: string | null
          receipt_storage_path?: string | null
          requisition_id?: string | null
          status?: string
          updated_at?: string
          voucher_ref?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_finance_payments_confirmed_by_staff_id_fkey"
            columns: ["confirmed_by_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_financial_periods: {
        Row: {
          created_at: string
          end_date: string
          id: string
          locked_at: string | null
          locked_by_staff_id: string | null
          notes: string
          period_index: number
          period_label: string
          period_type: string
          period_year: number
          start_date: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_date: string
          id?: string
          locked_at?: string | null
          locked_by_staff_id?: string | null
          notes?: string
          period_index?: number
          period_label: string
          period_type?: string
          period_year: number
          start_date: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          end_date?: string
          id?: string
          locked_at?: string | null
          locked_by_staff_id?: string | null
          notes?: string
          period_index?: number
          period_label?: string
          period_type?: string
          period_year?: number
          start_date?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_financial_periods_locked_by_staff_id_fkey"
            columns: ["locked_by_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_financial_requests: {
        Row: {
          amount: number
          client_request_id: string
          created_at: string
          currency: string
          linked_work_id: string | null
          payment_status: string
          purpose: string
          request_id: string
          requester_staff_id: string | null
          status: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          amount: number
          client_request_id: string
          created_at?: string
          currency: string
          linked_work_id?: string | null
          payment_status?: string
          purpose: string
          request_id?: string
          requester_staff_id?: string | null
          status?: string
          updated_at?: string
          version?: number
        }
        Update: {
          amount?: number
          client_request_id?: string
          created_at?: string
          currency?: string
          linked_work_id?: string | null
          payment_status?: string
          purpose?: string
          request_id?: string
          requester_staff_id?: string | null
          status?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "emis_financial_requests_linked_work_id_fkey"
            columns: ["linked_work_id"]
            isOneToOne: false
            referencedRelation: "emis_work_items"
            referencedColumns: ["work_id"]
          },
          {
            foreignKeyName: "emis_financial_requests_requester_staff_id_fkey"
            columns: ["requester_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_financial_reviews: {
        Row: {
          action: string
          created_at: string
          external_evidence_ref: string | null
          idempotency_key: string
          reason: string
          request_id: string
          review_id: string
          reviewer_staff_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          external_evidence_ref?: string | null
          idempotency_key: string
          reason: string
          request_id: string
          review_id?: string
          reviewer_staff_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          external_evidence_ref?: string | null
          idempotency_key?: string
          reason?: string
          request_id?: string
          review_id?: string
          reviewer_staff_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "emis_financial_reviews_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "emis_financial_requests"
            referencedColumns: ["request_id"]
          },
          {
            foreignKeyName: "emis_financial_reviews_reviewer_staff_id_fkey"
            columns: ["reviewer_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_grievance_messages: {
        Row: {
          body: string
          created_at: string
          from_hr: boolean
          grievance_id: string
          id: string
          sender_staff_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          from_hr?: boolean
          grievance_id: string
          id?: string
          sender_staff_id: string
        }
        Update: {
          body?: string
          created_at?: string
          from_hr?: boolean
          grievance_id?: string
          id?: string
          sender_staff_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_grievance_messages_grievance_id_fkey"
            columns: ["grievance_id"]
            isOneToOne: false
            referencedRelation: "emis_grievances"
            referencedColumns: ["grievance_id"]
          },
        ]
      }
      emis_grievances: {
        Row: {
          attachments: NonNullable<Json>
          category: string
          created_at: string
          description: string
          grievance_id: string
          reference: string
          staff_id: string
          status: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          category?: string
          created_at?: string
          description: string
          grievance_id?: string
          reference: string
          staff_id: string
          status?: string
          subject: string
          updated_at?: string
        }
        Update: {
          attachments?: NonNullable<Json>
          category?: string
          created_at?: string
          description?: string
          grievance_id?: string
          reference?: string
          staff_id?: string
          status?: string
          subject?: string
          updated_at?: string
        }
        Relationships: []
      }
      emis_hr_requests: {
        Row: {
          attachments: NonNullable<Json>
          created_at: string
          description: string
          feedback: string
          id: string
          request_type: string
          reviewed_at: string | null
          reviewed_by: string | null
          staff_id: string
          status: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          created_at?: string
          description: string
          feedback?: string
          id?: string
          request_type?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          staff_id: string
          status?: string
          subject: string
          updated_at?: string
        }
        Update: {
          attachments?: NonNullable<Json>
          created_at?: string
          description?: string
          feedback?: string
          id?: string
          request_type?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          staff_id?: string
          status?: string
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_hr_requests_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_income_records: {
        Row: {
          amount_received: number
          created_at: string
          currency: string
          date_received: string
          funding_organisation: string
          funding_period: string
          id: string
          income_ref: string
          income_source: string
          notes: string
          project_code: string | null
          supporting_documents: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_received?: number
          created_at?: string
          currency?: string
          date_received?: string
          funding_organisation?: string
          funding_period?: string
          id?: string
          income_ref: string
          income_source?: string
          notes?: string
          project_code?: string | null
          supporting_documents?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          amount_received?: number
          created_at?: string
          currency?: string
          date_received?: string
          funding_organisation?: string
          funding_period?: string
          id?: string
          income_ref?: string
          income_source?: string
          notes?: string
          project_code?: string | null
          supporting_documents?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      emis_invitations: {
        Row: {
          accepted_at: string | null
          activation_status: string
          created_at: string
          delivery_error: string | null
          delivery_status: string
          department_id: string | null
          email: string
          expires_at: string
          id: string
          invited_by: string | null
          role: string
          staff_id: string | null
          token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          activation_status?: string
          created_at?: string
          delivery_error?: string | null
          delivery_status?: string
          department_id?: string | null
          email: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          role: string
          staff_id?: string | null
          token: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          activation_status?: string
          created_at?: string
          delivery_error?: string | null
          delivery_status?: string
          department_id?: string | null
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          role?: string
          staff_id?: string | null
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_invitations_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_jira_config: {
        Row: {
          account_email: string | null
          api_token: string | null
          created_at: string
          default_issue_type: string
          default_project_key: string | null
          id: string
          inbound_enabled: boolean
          last_test_at: string | null
          last_test_message: string | null
          last_test_ok: boolean | null
          site_url: string | null
          status_map: NonNullable<Json>
          sync_enabled: boolean
          updated_at: string
          webhook_failures: number
          webhook_last_event_at: string | null
          webhook_last_message: string | null
          webhook_last_status: string | null
          webhook_secret: string | null
        }
        ComputedFields: never
        Insert: {
          account_email?: string | null
          api_token?: string | null
          created_at?: string
          default_issue_type?: string
          default_project_key?: string | null
          id?: string
          inbound_enabled?: boolean
          last_test_at?: string | null
          last_test_message?: string | null
          last_test_ok?: boolean | null
          site_url?: string | null
          status_map?: NonNullable<Json>
          sync_enabled?: boolean
          updated_at?: string
          webhook_failures?: number
          webhook_last_event_at?: string | null
          webhook_last_message?: string | null
          webhook_last_status?: string | null
          webhook_secret?: string | null
        }
        Update: {
          account_email?: string | null
          api_token?: string | null
          created_at?: string
          default_issue_type?: string
          default_project_key?: string | null
          id?: string
          inbound_enabled?: boolean
          last_test_at?: string | null
          last_test_message?: string | null
          last_test_ok?: boolean | null
          site_url?: string | null
          status_map?: NonNullable<Json>
          sync_enabled?: boolean
          updated_at?: string
          webhook_failures?: number
          webhook_last_event_at?: string | null
          webhook_last_message?: string | null
          webhook_last_status?: string | null
          webhook_secret?: string | null
        }
        Relationships: []
      }
      emis_jira_department_map: {
        Row: {
          created_at: string
          department_code: string
          is_enabled: boolean
          issue_type: string
          project_key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          department_code: string
          is_enabled?: boolean
          issue_type?: string
          project_key: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          department_code?: string
          is_enabled?: boolean
          issue_type?: string
          project_key?: string
          updated_at?: string
        }
        Relationships: []
      }
      emis_jira_outbox: {
        Row: {
          attempts: number
          created_at: string
          id: number
          processed_at: string | null
          reason: string
          task_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          id?: number
          processed_at?: string | null
          reason?: string
          task_id: string
        }
        Update: {
          attempts?: number
          created_at?: string
          id?: number
          processed_at?: string | null
          reason?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_jira_outbox_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "emis_staff_tasks"
            referencedColumns: ["task_id"]
          },
        ]
      }
      emis_jira_sync_events: {
        Row: {
          action: string
          created_at: string
          direction: string
          event_id: string
          message: string | null
          outcome: string
          task_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          direction: string
          event_id: string
          message?: string | null
          outcome: string
          task_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          direction?: string
          event_id?: string
          message?: string | null
          outcome?: string
          task_id?: string | null
        }
        Relationships: []
      }
      emis_jira_sync_log: {
        Row: {
          action: string
          actor_staff_id: string | null
          created_at: string
          direction: string
          event_id: string | null
          id: string
          message: string | null
          status: string
          task_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_staff_id?: string | null
          created_at?: string
          direction: string
          event_id?: string | null
          id?: string
          message?: string | null
          status: string
          task_id?: string | null
        }
        Update: {
          action?: string
          actor_staff_id?: string | null
          created_at?: string
          direction?: string
          event_id?: string | null
          id?: string
          message?: string | null
          status?: string
          task_id?: string | null
        }
        Relationships: []
      }
      emis_jira_task_links: {
        Row: {
          created_at: string
          jira_issue_id: string | null
          jira_issue_key: string | null
          jira_project_key: string | null
          last_direction: string | null
          last_error: string | null
          last_event_id: string | null
          last_synced_at: string | null
          next_retry_at: string | null
          pushed_attachment_ids: string[]
          pushed_comment_ids: string[]
          remote_updated_at: string | null
          retry_count: number
          sync_state: string
          task_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          jira_issue_id?: string | null
          jira_issue_key?: string | null
          jira_project_key?: string | null
          last_direction?: string | null
          last_error?: string | null
          last_event_id?: string | null
          last_synced_at?: string | null
          next_retry_at?: string | null
          pushed_attachment_ids?: string[]
          pushed_comment_ids?: string[]
          remote_updated_at?: string | null
          retry_count?: number
          sync_state?: string
          task_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          jira_issue_id?: string | null
          jira_issue_key?: string | null
          jira_project_key?: string | null
          last_direction?: string | null
          last_error?: string | null
          last_event_id?: string | null
          last_synced_at?: string | null
          next_retry_at?: string | null
          pushed_attachment_ids?: string[]
          pushed_comment_ids?: string[]
          remote_updated_at?: string | null
          retry_count?: number
          sync_state?: string
          task_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_jira_task_links_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: true
            referencedRelation: "emis_staff_tasks"
            referencedColumns: ["task_id"]
          },
        ]
      }
      emis_jira_user_map: {
        Row: {
          jira_account_id: string | null
          jira_email: string | null
          staff_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          jira_account_id?: string | null
          jira_email?: string | null
          staff_id: string
          updated_at?: string
        }
        Update: {
          jira_account_id?: string | null
          jira_email?: string | null
          staff_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_jira_user_map_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: true
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_jira_webhook_events: {
        Row: {
          attempts: number
          event_id: string
          issue_key: string | null
          message: string | null
          payload: Json | null
          processed_at: string | null
          received_at: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          event_id: string
          issue_key?: string | null
          message?: string | null
          payload?: Json | null
          processed_at?: string | null
          received_at?: string
          status?: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          event_id?: string
          issue_key?: string | null
          message?: string | null
          payload?: Json | null
          processed_at?: string | null
          received_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      emis_job_applications: {
        Row: {
          applicant_name: string
          applied_at: string
          created_at: string
          email: string | null
          id: string
          phone: string | null
          profile: NonNullable<Json>
          status: string
          vacancy_id: string
        }
        ComputedFields: never
        Insert: {
          applicant_name: string
          applied_at?: string
          created_at?: string
          email?: string | null
          id?: string
          phone?: string | null
          profile?: NonNullable<Json>
          status?: string
          vacancy_id: string
        }
        Update: {
          applicant_name?: string
          applied_at?: string
          created_at?: string
          email?: string | null
          id?: string
          phone?: string | null
          profile?: NonNullable<Json>
          status?: string
          vacancy_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_job_applications_vacancy_id_fkey"
            columns: ["vacancy_id"]
            isOneToOne: false
            referencedRelation: "emis_job_vacancies"
            referencedColumns: ["id"]
          },
        ]
      }
      emis_job_interviews: {
        Row: {
          application_id: string
          assessment: string
          created_at: string
          id: string
          outcome: string
          scheduled_at: string | null
        }
        ComputedFields: never
        Insert: {
          application_id: string
          assessment?: string
          created_at?: string
          id?: string
          outcome?: string
          scheduled_at?: string | null
        }
        Update: {
          application_id?: string
          assessment?: string
          created_at?: string
          id?: string
          outcome?: string
          scheduled_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "emis_job_interviews_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "emis_job_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      emis_job_vacancies: {
        Row: {
          closing_date: string | null
          created_at: string
          department_code: string | null
          description: string
          id: string
          opening_date: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          closing_date?: string | null
          created_at?: string
          department_code?: string | null
          description?: string
          id?: string
          opening_date?: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          closing_date?: string | null
          created_at?: string
          department_code?: string | null
          description?: string
          id?: string
          opening_date?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      emis_learner_case_history: {
        Row: {
          actor_staff_id: string | null
          after_record: Json | null
          before_record: Json | null
          case_id: string
          created_at: string
          history_id: string
        }
        ComputedFields: never
        Insert: {
          actor_staff_id?: string | null
          after_record?: Json | null
          before_record?: Json | null
          case_id: string
          created_at?: string
          history_id?: string
        }
        Update: {
          actor_staff_id?: string | null
          after_record?: Json | null
          before_record?: Json | null
          case_id?: string
          created_at?: string
          history_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_learner_case_history_actor_staff_id_fkey"
            columns: ["actor_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_learner_case_history_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "emis_learner_cases"
            referencedColumns: ["case_id"]
          },
        ]
      }
      emis_learner_cases: {
        Row: {
          assigned_to_staff_id: string | null
          case_id: string
          category: string
          concern: string
          created_at: string
          created_by_staff_id: string | null
          follow_up_at: string | null
          learner_id: string
          status: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          assigned_to_staff_id?: string | null
          case_id?: string
          category: string
          concern: string
          created_at?: string
          created_by_staff_id?: string | null
          follow_up_at?: string | null
          learner_id: string
          status?: string
          updated_at?: string
          version?: number
        }
        Update: {
          assigned_to_staff_id?: string | null
          case_id?: string
          category?: string
          concern?: string
          created_at?: string
          created_by_staff_id?: string | null
          follow_up_at?: string | null
          learner_id?: string
          status?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "emis_learner_cases_assigned_to_staff_id_fkey"
            columns: ["assigned_to_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_learner_cases_created_by_staff_id_fkey"
            columns: ["created_by_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_learner_cases_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "emis_learners"
            referencedColumns: ["learner_id"]
          },
        ]
      }
      emis_learner_interactions: {
        Row: {
          case_id: string
          contact_summary: string
          created_at: string
          follow_up_at: string | null
          interaction_id: string
          outcome: string
          recorded_by_staff_id: string | null
        }
        ComputedFields: never
        Insert: {
          case_id: string
          contact_summary: string
          created_at?: string
          follow_up_at?: string | null
          interaction_id?: string
          outcome?: string
          recorded_by_staff_id?: string | null
        }
        Update: {
          case_id?: string
          contact_summary?: string
          created_at?: string
          follow_up_at?: string | null
          interaction_id?: string
          outcome?: string
          recorded_by_staff_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "emis_learner_interactions_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "emis_learner_cases"
            referencedColumns: ["case_id"]
          },
          {
            foreignKeyName: "emis_learner_interactions_recorded_by_staff_id_fkey"
            columns: ["recorded_by_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_learners: {
        Row: {
          application_id: string
          display_name: string
          enrolled_at: string
          learner_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          display_name: string
          enrolled_at?: string
          learner_id?: string
          status?: string
        }
        Update: {
          application_id?: string
          display_name?: string
          enrolled_at?: string
          learner_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_learners_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: true
            referencedRelation: "emis_applications"
            referencedColumns: ["application_id"]
          },
        ]
      }
      emis_leave_entitlements: {
        Row: {
          accrual_start: string | null
          annual_entitlement_days: number
          category: string
          created_at: string
          id: string
          notes: string
          staff_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accrual_start?: string | null
          annual_entitlement_days?: number
          category: string
          created_at?: string
          id?: string
          notes?: string
          staff_id: string
          updated_at?: string
        }
        Update: {
          accrual_start?: string | null
          annual_entitlement_days?: number
          category?: string
          created_at?: string
          id?: string
          notes?: string
          staff_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_leave_entitlements_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_leave_requests: {
        Row: {
          approver: string | null
          attachments: NonNullable<Json>
          category: string
          client_request_id: string | null
          created_at: string
          employee_note: string
          end_date: string
          feedback: string
          leave_id: string
          reviewed_by: string | null
          staff_id: string | null
          start_date: string
          status: string
        }
        ComputedFields: never
        Insert: {
          approver?: string | null
          attachments?: NonNullable<Json>
          category: string
          client_request_id?: string | null
          created_at?: string
          employee_note?: string
          end_date: string
          feedback?: string
          leave_id?: string
          reviewed_by?: string | null
          staff_id?: string | null
          start_date: string
          status?: string
        }
        Update: {
          approver?: string | null
          attachments?: NonNullable<Json>
          category?: string
          client_request_id?: string | null
          created_at?: string
          employee_note?: string
          end_date?: string
          feedback?: string
          leave_id?: string
          reviewed_by?: string | null
          staff_id?: string | null
          start_date?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_leave_requests_approver_fkey"
            columns: ["approver"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_leave_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_leave_requests_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_meal_checks: {
        Row: {
          activity_id: string
          check_id: string
          checked_by_staff_id: string | null
          created_at: string
          idempotency_key: string
          query_text: string
          result: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          check_id?: string
          checked_by_staff_id?: string | null
          created_at?: string
          idempotency_key: string
          query_text: string
          result: string
        }
        Update: {
          activity_id?: string
          check_id?: string
          checked_by_staff_id?: string | null
          created_at?: string
          idempotency_key?: string
          query_text?: string
          result?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_meal_checks_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "emis_programme_activities"
            referencedColumns: ["activity_id"]
          },
          {
            foreignKeyName: "emis_meal_checks_checked_by_staff_id_fkey"
            columns: ["checked_by_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          id: string
          read_at: string | null
          recalled_at: string | null
          recipient_staff_id: string
          sender_staff_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          conversation_id: string
          created_at?: string
          id?: string
          read_at?: string | null
          recalled_at?: string | null
          recipient_staff_id: string
          sender_staff_id: string
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          id?: string
          read_at?: string | null
          recalled_at?: string | null
          recipient_staff_id?: string
          sender_staff_id?: string
        }
        Relationships: []
      }
      emis_notifications: {
        Row: {
          actor_staff_id: string | null
          created_at: string
          dismissed_batch: string | null
          inbox_message_id: string | null
          message: string
          notification_id: string
          notification_type: string
          read_at: string | null
          recipient_staff_id: string | null
          record_id: string | null
          record_type: string | null
          work_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_staff_id?: string | null
          created_at?: string
          dismissed_batch?: string | null
          inbox_message_id?: string | null
          message: string
          notification_id?: string
          notification_type: string
          read_at?: string | null
          recipient_staff_id?: string | null
          record_id?: string | null
          record_type?: string | null
          work_id?: string | null
        }
        Update: {
          actor_staff_id?: string | null
          created_at?: string
          dismissed_batch?: string | null
          inbox_message_id?: string | null
          message?: string
          notification_id?: string
          notification_type?: string
          read_at?: string | null
          recipient_staff_id?: string | null
          record_id?: string | null
          record_type?: string | null
          work_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "emis_notifications_recipient_staff_id_fkey"
            columns: ["recipient_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_notifications_work_id_fkey"
            columns: ["work_id"]
            isOneToOne: false
            referencedRelation: "emis_work_items"
            referencedColumns: ["work_id"]
          },
        ]
      }
      emis_onboarding: {
        Row: {
          appointment_date: string | null
          completion_date: string | null
          created_at: string
          department_assignment_date: string | null
          documentation_date: string | null
          id: string
          notes: string
          orientation_date: string | null
          recruitment_date: string | null
          staff_id: string
          stage: string
          status: string
          supervisor_assignment_date: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          appointment_date?: string | null
          completion_date?: string | null
          created_at?: string
          department_assignment_date?: string | null
          documentation_date?: string | null
          id?: string
          notes?: string
          orientation_date?: string | null
          recruitment_date?: string | null
          staff_id: string
          stage?: string
          status?: string
          supervisor_assignment_date?: string | null
          updated_at?: string
        }
        Update: {
          appointment_date?: string | null
          completion_date?: string | null
          created_at?: string
          department_assignment_date?: string | null
          documentation_date?: string | null
          id?: string
          notes?: string
          orientation_date?: string | null
          recruitment_date?: string | null
          staff_id?: string
          stage?: string
          status?: string
          supervisor_assignment_date?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_onboarding_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_operational_reports: {
        Row: {
          achievements: string
          attachments: NonNullable<Json>
          author_staff_id: string
          challenges: string
          created_at: string
          department_code: string
          feedback: string
          id: string
          next_steps: string
          parent_report_id: string | null
          period_label: string
          recipient_staff_id: string
          reference: string
          report_category: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          summary: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          achievements?: string
          attachments?: NonNullable<Json>
          author_staff_id: string
          challenges?: string
          created_at?: string
          department_code: string
          feedback?: string
          id?: string
          next_steps?: string
          parent_report_id?: string | null
          period_label: string
          recipient_staff_id: string
          reference: string
          report_category: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          summary: string
          title: string
          updated_at?: string
        }
        Update: {
          achievements?: string
          attachments?: NonNullable<Json>
          author_staff_id?: string
          challenges?: string
          created_at?: string
          department_code?: string
          feedback?: string
          id?: string
          next_steps?: string
          parent_report_id?: string | null
          period_label?: string
          recipient_staff_id?: string
          reference?: string
          report_category?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          summary?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_operational_reports_author_staff_id_fkey"
            columns: ["author_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_operational_reports_parent_report_id_fkey"
            columns: ["parent_report_id"]
            isOneToOne: false
            referencedRelation: "emis_operational_reports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "emis_operational_reports_recipient_staff_id_fkey"
            columns: ["recipient_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_operational_reports_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_org_roles: {
        Row: {
          allowed_actions: NonNullable<Json>
          created_at: string
          created_by: string | null
          dashboard_key: string | null
          dashboard_name: string | null
          department_code: string
          description: string
          permitted_apps: NonNullable<Json>
          role_id: string
          role_name: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allowed_actions?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          dashboard_key?: string | null
          dashboard_name?: string | null
          department_code: string
          description?: string
          permitted_apps?: NonNullable<Json>
          role_id?: string
          role_name: string
          status?: string
          updated_at?: string
        }
        Update: {
          allowed_actions?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          dashboard_key?: string | null
          dashboard_name?: string | null
          department_code?: string
          description?: string
          permitted_apps?: NonNullable<Json>
          role_id?: string
          role_name?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_org_roles_department_code_fkey"
            columns: ["department_code"]
            isOneToOne: false
            referencedRelation: "emis_departments"
            referencedColumns: ["code"]
          },
        ]
      }
      emis_positions: {
        Row: {
          created_at: string
          dashboard_key: string | null
          department_code: string | null
          position_id: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dashboard_key?: string | null
          department_code?: string | null
          position_id?: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          dashboard_key?: string | null
          department_code?: string | null
          position_id?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      emis_programme_activities: {
        Row: {
          activity_date: string
          activity_id: string
          client_request_id: string
          created_at: string
          department_code: string
          description: string
          region: string | null
          status: string
          submitted_by_staff_id: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activity_date: string
          activity_id?: string
          client_request_id: string
          created_at?: string
          department_code: string
          description?: string
          region?: string | null
          status?: string
          submitted_by_staff_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          activity_date?: string
          activity_id?: string
          client_request_id?: string
          created_at?: string
          department_code?: string
          description?: string
          region?: string | null
          status?: string
          submitted_by_staff_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_programme_activities_submitted_by_staff_id_fkey"
            columns: ["submitted_by_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_qr_attendance_events: {
        Row: {
          action: string
          created_at: string
          distance_m: number | null
          event_id: string
          exception_note: string
          exception_requested: boolean
          gps_accuracy_m: number | null
          gps_latitude: number | null
          gps_longitude: number | null
          gps_status: string
          location_id: string
          qr_status: string
          reference_no: string
          staff_id: string
          token_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          distance_m?: number | null
          event_id?: string
          exception_note?: string
          exception_requested?: boolean
          gps_accuracy_m?: number | null
          gps_latitude?: number | null
          gps_longitude?: number | null
          gps_status?: string
          location_id: string
          qr_status?: string
          reference_no: string
          staff_id: string
          token_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          distance_m?: number | null
          event_id?: string
          exception_note?: string
          exception_requested?: boolean
          gps_accuracy_m?: number | null
          gps_latitude?: number | null
          gps_longitude?: number | null
          gps_status?: string
          location_id?: string
          qr_status?: string
          reference_no?: string
          staff_id?: string
          token_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "emis_qr_attendance_events_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "emis_qr_locations"
            referencedColumns: ["location_id"]
          },
          {
            foreignKeyName: "emis_qr_attendance_events_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_qr_attendance_events_token_id_fkey"
            columns: ["token_id"]
            isOneToOne: false
            referencedRelation: "emis_qr_tokens"
            referencedColumns: ["token_id"]
          },
        ]
      }
      emis_qr_events: {
        Row: {
          accuracy: number | null
          action: string
          created_at: string
          distance_m: number | null
          event_id: string
          exception_note: string
          gps_status: string
          latitude: number | null
          location_id: string
          longitude: number | null
          qr_status: string
          reference_no: string
          staff_id: string
          token_id: string | null
        }
        ComputedFields: never
        Insert: {
          accuracy?: number | null
          action: string
          created_at?: string
          distance_m?: number | null
          event_id?: string
          exception_note?: string
          gps_status?: string
          latitude?: number | null
          location_id: string
          longitude?: number | null
          qr_status?: string
          reference_no: string
          staff_id: string
          token_id?: string | null
        }
        Update: {
          accuracy?: number | null
          action?: string
          created_at?: string
          distance_m?: number | null
          event_id?: string
          exception_note?: string
          gps_status?: string
          latitude?: number | null
          location_id?: string
          longitude?: number | null
          qr_status?: string
          reference_no?: string
          staff_id?: string
          token_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "emis_qr_events_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "emis_qr_locations"
            referencedColumns: ["location_id"]
          },
          {
            foreignKeyName: "emis_qr_events_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_qr_events_token_id_fkey"
            columns: ["token_id"]
            isOneToOne: false
            referencedRelation: "emis_qr_tokens"
            referencedColumns: ["token_id"]
          },
        ]
      }
      emis_qr_locations: {
        Row: {
          created_at: string
          created_by: string | null
          department_code: string | null
          geofence_radius_m: number
          is_active: boolean
          latitude: number | null
          location_code: string
          location_id: string
          location_name: string
          location_type: string
          longitude: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          department_code?: string | null
          geofence_radius_m?: number
          is_active?: boolean
          latitude?: number | null
          location_code: string
          location_id?: string
          location_name: string
          location_type?: string
          longitude?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          department_code?: string | null
          geofence_radius_m?: number
          is_active?: boolean
          latitude?: number | null
          location_code?: string
          location_id?: string
          location_name?: string
          location_type?: string
          longitude?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      emis_qr_tokens: {
        Row: {
          expires_at: string
          is_revoked: boolean
          issued_at: string
          location_id: string
          nonce: string
          rotated_at: string | null
          rotation_seconds: number
          signature: string
          token_id: string
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          is_revoked?: boolean
          issued_at?: string
          location_id: string
          nonce: string
          rotated_at?: string | null
          rotation_seconds?: number
          signature: string
          token_id?: string
        }
        Update: {
          expires_at?: string
          is_revoked?: boolean
          issued_at?: string
          location_id?: string
          nonce?: string
          rotated_at?: string | null
          rotation_seconds?: number
          signature?: string
          token_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_qr_tokens_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "emis_qr_locations"
            referencedColumns: ["location_id"]
          },
        ]
      }
      emis_reconciliations: {
        Row: {
          account_label: string
          adjustments: number
          created_at: string
          currency: string
          deposits_in_transit: number
          difference: number
          id: string
          notes: string
          outstanding_payments: number
          period_label: string
          prepared_by_staff_id: string | null
          reconciliation_ref: string
          recorded_balance: number
          reviewed_by_staff_id: string | null
          statement_balance: number
          statement_name: string | null
          statement_storage_path: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_label?: string
          adjustments?: number
          created_at?: string
          currency?: string
          deposits_in_transit?: number
          difference?: number
          id?: string
          notes?: string
          outstanding_payments?: number
          period_label?: string
          prepared_by_staff_id?: string | null
          reconciliation_ref: string
          recorded_balance?: number
          reviewed_by_staff_id?: string | null
          statement_balance?: number
          statement_name?: string | null
          statement_storage_path?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          account_label?: string
          adjustments?: number
          created_at?: string
          currency?: string
          deposits_in_transit?: number
          difference?: number
          id?: string
          notes?: string
          outstanding_payments?: number
          period_label?: string
          prepared_by_staff_id?: string | null
          reconciliation_ref?: string
          recorded_balance?: number
          reviewed_by_staff_id?: string | null
          statement_balance?: number
          statement_name?: string | null
          statement_storage_path?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_reconciliations_prepared_by_staff_id_fkey"
            columns: ["prepared_by_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_reconciliations_reviewed_by_staff_id_fkey"
            columns: ["reviewed_by_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_referral_history: {
        Row: {
          actor_staff_id: string | null
          after_record: Json | null
          before_record: Json | null
          created_at: string
          history_id: string
          referral_id: string
        }
        ComputedFields: never
        Insert: {
          actor_staff_id?: string | null
          after_record?: Json | null
          before_record?: Json | null
          created_at?: string
          history_id?: string
          referral_id: string
        }
        Update: {
          actor_staff_id?: string | null
          after_record?: Json | null
          before_record?: Json | null
          created_at?: string
          history_id?: string
          referral_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_referral_history_actor_staff_id_fkey"
            columns: ["actor_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_referral_history_referral_id_fkey"
            columns: ["referral_id"]
            isOneToOne: false
            referencedRelation: "emis_technical_referrals"
            referencedColumns: ["referral_id"]
          },
        ]
      }
      emis_reporting_relationships: {
        Row: {
          category: string
          configured_by: string | null
          created_at: string
          department_code: string | null
          id: string
          is_active: boolean
          notes: string
          recipient_staff_id: string
          reporter_staff_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          configured_by?: string | null
          created_at?: string
          department_code?: string | null
          id?: string
          is_active?: boolean
          notes?: string
          recipient_staff_id: string
          reporter_staff_id: string
          updated_at?: string
        }
        Update: {
          category?: string
          configured_by?: string | null
          created_at?: string
          department_code?: string | null
          id?: string
          is_active?: boolean
          notes?: string
          recipient_staff_id?: string
          reporter_staff_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_reporting_relationships_recipient_staff_id_fkey"
            columns: ["recipient_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_reporting_relationships_reporter_staff_id_fkey"
            columns: ["reporter_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_scope_of_work: {
        Row: {
          attachments: NonNullable<Json>
          created_at: string
          deliverables: string
          department_code: string | null
          hr_feedback: string
          id: string
          key_activities: string
          period_label: string
          reference: string
          reporting_period: string
          responsibilities: string
          reviewed_at: string | null
          reviewed_by: string | null
          staff_id: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          created_at?: string
          deliverables?: string
          department_code?: string | null
          hr_feedback?: string
          id?: string
          key_activities?: string
          period_label: string
          reference: string
          reporting_period?: string
          responsibilities: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          staff_id: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          attachments?: NonNullable<Json>
          created_at?: string
          deliverables?: string
          department_code?: string | null
          hr_feedback?: string
          id?: string
          key_activities?: string
          period_label?: string
          reference?: string
          reporting_period?: string
          responsibilities?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          staff_id?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_scope_of_work_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_scope_of_work_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_security_audit_logs: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          details: string
          id: string
          ip_address: string | null
          metadata: Json | null
          outcome: string
          record_ref: string
          record_type: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          details: string
          id?: string
          ip_address?: string | null
          metadata?: Json | null
          outcome?: string
          record_ref: string
          record_type: string
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          details?: string
          id?: string
          ip_address?: string | null
          metadata?: Json | null
          outcome?: string
          record_ref?: string
          record_type?: string
        }
        Relationships: []
      }
      emis_staff: {
        Row: {
          contract_duration_months: number | null
          contract_type: string | null
          created_at: string
          dashboard_key: string | null
          dashboard_name: string | null
          date_of_birth: string | null
          department_code: string | null
          department_name: string | null
          email: string | null
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          emergency_contact_relationship: string | null
          employee_number: string | null
          employment_start_date: string | null
          full_name: string
          gender: string | null
          national_id: string | null
          phone: string | null
          position: string
          professional_experience: NonNullable<Json>
          qualifications: NonNullable<Json>
          region: string | null
          residential_address: string | null
          staff_id: string
          status: string
          supervisor_staff_id: string | null
          supporting_documents: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          contract_duration_months?: number | null
          contract_type?: string | null
          created_at?: string
          dashboard_key?: string | null
          dashboard_name?: string | null
          date_of_birth?: string | null
          department_code?: string | null
          department_name?: string | null
          email?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          emergency_contact_relationship?: string | null
          employee_number?: string | null
          employment_start_date?: string | null
          full_name: string
          gender?: string | null
          national_id?: string | null
          phone?: string | null
          position: string
          professional_experience?: NonNullable<Json>
          qualifications?: NonNullable<Json>
          region?: string | null
          residential_address?: string | null
          staff_id: string
          status?: string
          supervisor_staff_id?: string | null
          supporting_documents?: NonNullable<Json>
        }
        Update: {
          contract_duration_months?: number | null
          contract_type?: string | null
          created_at?: string
          dashboard_key?: string | null
          dashboard_name?: string | null
          date_of_birth?: string | null
          department_code?: string | null
          department_name?: string | null
          email?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          emergency_contact_relationship?: string | null
          employee_number?: string | null
          employment_start_date?: string | null
          full_name?: string
          gender?: string | null
          national_id?: string | null
          phone?: string | null
          position?: string
          professional_experience?: NonNullable<Json>
          qualifications?: NonNullable<Json>
          region?: string | null
          residential_address?: string | null
          staff_id?: string
          status?: string
          supervisor_staff_id?: string | null
          supporting_documents?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "emis_staff_department_code_fkey"
            columns: ["department_code"]
            isOneToOne: false
            referencedRelation: "emis_departments"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "emis_staff_supervisor_staff_id_fkey"
            columns: ["supervisor_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_staff_auth_bindings: {
        Row: {
          auth_user_id: string
          bound_at: string
          bound_by: string | null
          is_active: boolean
          staff_id: string
        }
        ComputedFields: never
        Insert: {
          auth_user_id: string
          bound_at?: string
          bound_by?: string | null
          is_active?: boolean
          staff_id: string
        }
        Update: {
          auth_user_id?: string
          bound_at?: string
          bound_by?: string | null
          is_active?: boolean
          staff_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_staff_auth_bindings_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: true
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_staff_department_assignments: {
        Row: {
          assigned_by: string | null
          created_at: string
          department_code: string
          effective_date: string
          id: string
          is_primary: boolean
          staff_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          created_at?: string
          department_code: string
          effective_date?: string
          id?: string
          is_primary?: boolean
          staff_id: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          department_code?: string
          effective_date?: string
          id?: string
          is_primary?: boolean
          staff_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_staff_department_assignments_department_code_fkey"
            columns: ["department_code"]
            isOneToOne: false
            referencedRelation: "emis_departments"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "emis_staff_department_assignments_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_staff_role_assignments: {
        Row: {
          assigned_at: string
          assignment_id: string
          is_active: boolean
          org_role_id: string | null
          role_code: string
          role_label: string
          scope_id: string
          scope_type: string
          staff_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          assignment_id?: string
          is_active?: boolean
          org_role_id?: string | null
          role_code: string
          role_label: string
          scope_id?: string
          scope_type: string
          staff_id: string
        }
        Update: {
          assigned_at?: string
          assignment_id?: string
          is_active?: boolean
          org_role_id?: string | null
          role_code?: string
          role_label?: string
          scope_id?: string
          scope_type?: string
          staff_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_staff_role_assignments_org_role_id_fkey"
            columns: ["org_role_id"]
            isOneToOne: false
            referencedRelation: "emis_org_roles"
            referencedColumns: ["role_id"]
          },
          {
            foreignKeyName: "emis_staff_role_assignments_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_staff_tasks: {
        Row: {
          assigned_to_staff_id: string | null
          attachments: NonNullable<Json>
          comments: Json | null
          completed_at: string | null
          created_at: string
          created_by_staff_id: string | null
          department_code: string | null
          description: string | null
          due_date: string | null
          estimated_hours: number | null
          jira_issue_type: string | null
          jira_key: string | null
          linked_decision_id: string | null
          linked_report_id: string | null
          position: number
          priority: string
          progression: string
          reminder_state: NonNullable<Json>
          review_feedback: string | null
          staff_id: string | null
          start_date: string | null
          tags: string[] | null
          task_id: string
          title: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to_staff_id?: string | null
          attachments?: NonNullable<Json>
          comments?: Json | null
          completed_at?: string | null
          created_at?: string
          created_by_staff_id?: string | null
          department_code?: string | null
          description?: string | null
          due_date?: string | null
          estimated_hours?: number | null
          jira_issue_type?: string | null
          jira_key?: string | null
          linked_decision_id?: string | null
          linked_report_id?: string | null
          position?: number
          priority?: string
          progression?: string
          reminder_state?: NonNullable<Json>
          review_feedback?: string | null
          staff_id?: string | null
          start_date?: string | null
          tags?: string[] | null
          task_id?: string
          title: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          assigned_to_staff_id?: string | null
          attachments?: NonNullable<Json>
          comments?: Json | null
          completed_at?: string | null
          created_at?: string
          created_by_staff_id?: string | null
          department_code?: string | null
          description?: string | null
          due_date?: string | null
          estimated_hours?: number | null
          jira_issue_type?: string | null
          jira_key?: string | null
          linked_decision_id?: string | null
          linked_report_id?: string | null
          position?: number
          priority?: string
          progression?: string
          reminder_state?: NonNullable<Json>
          review_feedback?: string | null
          staff_id?: string | null
          start_date?: string | null
          tags?: string[] | null
          task_id?: string
          title?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "emis_staff_tasks_assigned_to_staff_id_fkey"
            columns: ["assigned_to_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_staff_tasks_linked_report_id_fkey"
            columns: ["linked_report_id"]
            isOneToOne: false
            referencedRelation: "emis_operational_reports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "emis_staff_tasks_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_system_config: {
        Row: {
          key: string
          updated_at: string
          updated_by_staff_id: string | null
          value: string
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          updated_by_staff_id?: string | null
          value: string
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by_staff_id?: string | null
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_system_config_updated_by_staff_id_fkey"
            columns: ["updated_by_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_system_initialization: {
        Row: {
          auth_user_id: string
          id: string
          initial_super_admin_email: string
          initial_super_admin_id: string | null
          initialized_at: string
          initialized_by: string
          is_completed: boolean
        }
        ComputedFields: never
        Insert: {
          auth_user_id: string
          id?: string
          initial_super_admin_email: string
          initial_super_admin_id?: string | null
          initialized_at?: string
          initialized_by: string
          is_completed?: boolean
        }
        Update: {
          auth_user_id?: string
          id?: string
          initial_super_admin_email?: string
          initial_super_admin_id?: string | null
          initialized_at?: string
          initialized_by?: string
          is_completed?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "emis_system_initialization_initial_super_admin_id_fkey"
            columns: ["initial_super_admin_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_technical_referrals: {
        Row: {
          assigned_to_staff_id: string | null
          case_id: string
          created_at: string
          created_by_staff_id: string | null
          description: string
          referral_id: string
          result: string | null
          status: string
          title: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          assigned_to_staff_id?: string | null
          case_id: string
          created_at?: string
          created_by_staff_id?: string | null
          description: string
          referral_id?: string
          result?: string | null
          status?: string
          title: string
          updated_at?: string
          version?: number
        }
        Update: {
          assigned_to_staff_id?: string | null
          case_id?: string
          created_at?: string
          created_by_staff_id?: string | null
          description?: string
          referral_id?: string
          result?: string | null
          status?: string
          title?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "emis_technical_referrals_assigned_to_staff_id_fkey"
            columns: ["assigned_to_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_technical_referrals_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "emis_learner_cases"
            referencedColumns: ["case_id"]
          },
          {
            foreignKeyName: "emis_technical_referrals_created_by_staff_id_fkey"
            columns: ["created_by_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_training_programmes: {
        Row: {
          created_at: string
          description: string
          end_date: string | null
          id: string
          start_date: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          end_date?: string | null
          id?: string
          start_date?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          end_date?: string | null
          id?: string
          start_date?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      emis_training_records: {
        Row: {
          attendance_status: string
          certificate_name: string | null
          certificate_url: string | null
          completed_at: string | null
          created_at: string
          id: string
          programme_id: string
          staff_id: string
        }
        ComputedFields: never
        Insert: {
          attendance_status?: string
          certificate_name?: string | null
          certificate_url?: string | null
          completed_at?: string | null
          created_at?: string
          id?: string
          programme_id: string
          staff_id: string
        }
        Update: {
          attendance_status?: string
          certificate_name?: string | null
          certificate_url?: string | null
          completed_at?: string | null
          created_at?: string
          id?: string
          programme_id?: string
          staff_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_training_records_programme_id_fkey"
            columns: ["programme_id"]
            isOneToOne: false
            referencedRelation: "emis_training_programmes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "emis_training_records_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_work_comments: {
        Row: {
          author_staff_id: string | null
          comment_id: string
          comment_text: string
          created_at: string
          work_id: string
        }
        ComputedFields: never
        Insert: {
          author_staff_id?: string | null
          comment_id?: string
          comment_text: string
          created_at?: string
          work_id: string
        }
        Update: {
          author_staff_id?: string | null
          comment_id?: string
          comment_text?: string
          created_at?: string
          work_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_work_comments_author_staff_id_fkey"
            columns: ["author_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_work_comments_work_id_fkey"
            columns: ["work_id"]
            isOneToOne: false
            referencedRelation: "emis_work_items"
            referencedColumns: ["work_id"]
          },
        ]
      }
      emis_work_evidence: {
        Row: {
          byte_size: number
          content_type: string
          created_at: string
          evidence_id: string
          file_name: string
          storage_path: string
          uploaded_by_staff_id: string | null
          version: number
          work_id: string
        }
        ComputedFields: never
        Insert: {
          byte_size: number
          content_type: string
          created_at?: string
          evidence_id?: string
          file_name: string
          storage_path: string
          uploaded_by_staff_id?: string | null
          version: number
          work_id: string
        }
        Update: {
          byte_size?: number
          content_type?: string
          created_at?: string
          evidence_id?: string
          file_name?: string
          storage_path?: string
          uploaded_by_staff_id?: string | null
          version?: number
          work_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_work_evidence_uploaded_by_staff_id_fkey"
            columns: ["uploaded_by_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_work_evidence_work_id_fkey"
            columns: ["work_id"]
            isOneToOne: false
            referencedRelation: "emis_work_items"
            referencedColumns: ["work_id"]
          },
        ]
      }
      emis_work_history: {
        Row: {
          actor_staff_id: string | null
          after_record: Json | null
          before_record: Json | null
          created_at: string
          event_type: string
          history_id: string
          work_id: string
        }
        ComputedFields: never
        Insert: {
          actor_staff_id?: string | null
          after_record?: Json | null
          before_record?: Json | null
          created_at?: string
          event_type: string
          history_id?: string
          work_id: string
        }
        Update: {
          actor_staff_id?: string | null
          after_record?: Json | null
          before_record?: Json | null
          created_at?: string
          event_type?: string
          history_id?: string
          work_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_work_history_actor_staff_id_fkey"
            columns: ["actor_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_work_history_work_id_fkey"
            columns: ["work_id"]
            isOneToOne: false
            referencedRelation: "emis_work_items"
            referencedColumns: ["work_id"]
          },
        ]
      }
      emis_work_items: {
        Row: {
          assigned_to_staff_id: string | null
          blocker_reason: string | null
          category: string
          client_request_id: string
          created_at: string
          created_by_staff_id: string | null
          department_code: string
          description: string
          due_at: string | null
          evidence_summary: string | null
          owner_staff_id: string | null
          region: string | null
          related_id: string | null
          related_type: string | null
          review_reason: string | null
          status: string
          title: string
          updated_at: string
          version: number
          work_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_to_staff_id?: string | null
          blocker_reason?: string | null
          category: string
          client_request_id: string
          created_at?: string
          created_by_staff_id?: string | null
          department_code: string
          description?: string
          due_at?: string | null
          evidence_summary?: string | null
          owner_staff_id?: string | null
          region?: string | null
          related_id?: string | null
          related_type?: string | null
          review_reason?: string | null
          status?: string
          title: string
          updated_at?: string
          version?: number
          work_id?: string
        }
        Update: {
          assigned_to_staff_id?: string | null
          blocker_reason?: string | null
          category?: string
          client_request_id?: string
          created_at?: string
          created_by_staff_id?: string | null
          department_code?: string
          description?: string
          due_at?: string | null
          evidence_summary?: string | null
          owner_staff_id?: string | null
          region?: string | null
          related_id?: string | null
          related_type?: string | null
          review_reason?: string | null
          status?: string
          title?: string
          updated_at?: string
          version?: number
          work_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_work_items_assigned_to_staff_id_fkey"
            columns: ["assigned_to_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_work_items_created_by_staff_id_fkey"
            columns: ["created_by_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
          {
            foreignKeyName: "emis_work_items_owner_staff_id_fkey"
            columns: ["owner_staff_id"]
            isOneToOne: false
            referencedRelation: "emis_staff"
            referencedColumns: ["staff_id"]
          },
        ]
      }
      emis_workflow_history: {
        Row: {
          action: string
          actor_name: string | null
          actor_staff_id: string | null
          comments: string | null
          created_at: string
          from_status: string | null
          id: string
          request_id: string
          to_status: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_name?: string | null
          actor_staff_id?: string | null
          comments?: string | null
          created_at?: string
          from_status?: string | null
          id?: string
          request_id: string
          to_status?: string | null
        }
        Update: {
          action?: string
          actor_name?: string | null
          actor_staff_id?: string | null
          comments?: string | null
          created_at?: string
          from_status?: string | null
          id?: string
          request_id?: string
          to_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "emis_workflow_history_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "emis_cross_dept_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      emis_workflow_tasks: {
        Row: {
          comments: NonNullable<Json>
          completed_at: string | null
          created_at: string
          created_by_staff_id: string | null
          deadline: string | null
          department_code: string | null
          description: string | null
          evidence: NonNullable<Json>
          id: string
          priority: string
          progress: number
          request_id: string
          responsible_employee: string | null
          responsible_staff_id: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          comments?: NonNullable<Json>
          completed_at?: string | null
          created_at?: string
          created_by_staff_id?: string | null
          deadline?: string | null
          department_code?: string | null
          description?: string | null
          evidence?: NonNullable<Json>
          id?: string
          priority?: string
          progress?: number
          request_id: string
          responsible_employee?: string | null
          responsible_staff_id?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          comments?: NonNullable<Json>
          completed_at?: string | null
          created_at?: string
          created_by_staff_id?: string | null
          deadline?: string | null
          department_code?: string | null
          description?: string | null
          evidence?: NonNullable<Json>
          id?: string
          priority?: string
          progress?: number
          request_id?: string
          responsible_employee?: string | null
          responsible_staff_id?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emis_workflow_tasks_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "emis_cross_dept_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_beneficiaries: {
        Row: {
          created_at: string
          created_by: string | null
          created_by_name: string | null
          follow_up_notes: string | null
          full_name: string
          id: string
          location: string | null
          participation_status: string
          project_code: string | null
          reference: string
          registration_date: string | null
          services_received: string | null
          training_participation: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          follow_up_notes?: string | null
          full_name: string
          id?: string
          location?: string | null
          participation_status?: string
          project_code?: string | null
          reference: string
          registration_date?: string | null
          services_received?: string | null
          training_participation?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          follow_up_notes?: string | null
          full_name?: string
          id?: string
          location?: string | null
          participation_status?: string
          project_code?: string | null
          reference?: string
          registration_date?: string | null
          services_received?: string | null
          training_participation?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      meal_data_forms: {
        Row: {
          assigned_collector_ids: string[]
          created_at: string
          created_by: string | null
          created_by_name: string | null
          description: string | null
          id: string
          questions: NonNullable<Json>
          reference: string
          status: Database["public"]["Enums"]["meal_review_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_collector_ids?: string[]
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          description?: string | null
          id?: string
          questions?: NonNullable<Json>
          reference: string
          status?: Database["public"]["Enums"]["meal_review_status"]
          title: string
          updated_at?: string
        }
        Update: {
          assigned_collector_ids?: string[]
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          description?: string | null
          id?: string
          questions?: NonNullable<Json>
          reference?: string
          status?: Database["public"]["Enums"]["meal_review_status"]
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      meal_data_responses: {
        Row: {
          collection_date: string | null
          collector_name: string | null
          collector_staff_id: string | null
          created_at: string
          evidence: NonNullable<Json>
          form_id: string | null
          form_reference: string | null
          id: string
          responses: NonNullable<Json>
          review_notes: string | null
          review_status: Database["public"]["Enums"]["meal_review_status"]
          reviewed_at: string | null
          reviewed_by: string | null
        }
        ComputedFields: never
        Insert: {
          collection_date?: string | null
          collector_name?: string | null
          collector_staff_id?: string | null
          created_at?: string
          evidence?: NonNullable<Json>
          form_id?: string | null
          form_reference?: string | null
          id?: string
          responses?: NonNullable<Json>
          review_notes?: string | null
          review_status?: Database["public"]["Enums"]["meal_review_status"]
          reviewed_at?: string | null
          reviewed_by?: string | null
        }
        Update: {
          collection_date?: string | null
          collector_name?: string | null
          collector_staff_id?: string | null
          created_at?: string
          evidence?: NonNullable<Json>
          form_id?: string | null
          form_reference?: string | null
          id?: string
          responses?: NonNullable<Json>
          review_notes?: string | null
          review_status?: Database["public"]["Enums"]["meal_review_status"]
          reviewed_at?: string | null
          reviewed_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "meal_data_responses_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "meal_data_forms"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_evaluations: {
        Row: {
          actual_summary: string | null
          created_at: string
          evaluated_by: string | null
          evaluated_name: string | null
          evaluation_date: string
          evaluation_type: Database["public"]["Enums"]["meal_evaluation_type"]
          findings: string | null
          id: string
          methodology: string | null
          project_code: string | null
          recommendations: string | null
          reference: string
          status: Database["public"]["Enums"]["meal_review_status"]
          target_summary: string | null
        }
        ComputedFields: never
        Insert: {
          actual_summary?: string | null
          created_at?: string
          evaluated_by?: string | null
          evaluated_name?: string | null
          evaluation_date: string
          evaluation_type: Database["public"]["Enums"]["meal_evaluation_type"]
          findings?: string | null
          id?: string
          methodology?: string | null
          project_code?: string | null
          recommendations?: string | null
          reference: string
          status?: Database["public"]["Enums"]["meal_review_status"]
          target_summary?: string | null
        }
        Update: {
          actual_summary?: string | null
          created_at?: string
          evaluated_by?: string | null
          evaluated_name?: string | null
          evaluation_date?: string
          evaluation_type?: Database["public"]["Enums"]["meal_evaluation_type"]
          findings?: string | null
          id?: string
          methodology?: string | null
          project_code?: string | null
          recommendations?: string | null
          reference?: string
          status?: Database["public"]["Enums"]["meal_review_status"]
          target_summary?: string | null
        }
        Relationships: []
      }
      meal_feedback: {
        Row: {
          assigned_officer: string | null
          category: string
          closure_date: string | null
          created_at: string
          date_received: string
          department_code: string | null
          id: string
          programme: string | null
          reference: string
          resolution_notes: string | null
          resolution_status: Database["public"]["Enums"]["meal_feedback_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_officer?: string | null
          category: string
          closure_date?: string | null
          created_at?: string
          date_received: string
          department_code?: string | null
          id?: string
          programme?: string | null
          reference: string
          resolution_notes?: string | null
          resolution_status?: Database["public"]["Enums"]["meal_feedback_status"]
          updated_at?: string
        }
        Update: {
          assigned_officer?: string | null
          category?: string
          closure_date?: string | null
          created_at?: string
          date_received?: string
          department_code?: string | null
          id?: string
          programme?: string | null
          reference?: string
          resolution_notes?: string | null
          resolution_status?: Database["public"]["Enums"]["meal_feedback_status"]
          updated_at?: string
        }
        Relationships: []
      }
      meal_field_visits: {
        Row: {
          activity: string
          attachments: NonNullable<Json>
          challenges: string | null
          corrective_actions: string | null
          created_at: string
          id: string
          implementation_progress: string | null
          observations: string | null
          observer_name: string | null
          observer_staff_id: string | null
          project_code: string | null
          recommendations: string | null
          reference: string
          status: Database["public"]["Enums"]["meal_review_status"]
          visit_date: string
        }
        ComputedFields: never
        Insert: {
          activity: string
          attachments?: NonNullable<Json>
          challenges?: string | null
          corrective_actions?: string | null
          created_at?: string
          id?: string
          implementation_progress?: string | null
          observations?: string | null
          observer_name?: string | null
          observer_staff_id?: string | null
          project_code?: string | null
          recommendations?: string | null
          reference: string
          status?: Database["public"]["Enums"]["meal_review_status"]
          visit_date: string
        }
        Update: {
          activity?: string
          attachments?: NonNullable<Json>
          challenges?: string | null
          corrective_actions?: string | null
          created_at?: string
          id?: string
          implementation_progress?: string | null
          observations?: string | null
          observer_name?: string | null
          observer_staff_id?: string | null
          project_code?: string | null
          recommendations?: string | null
          reference?: string
          status?: Database["public"]["Enums"]["meal_review_status"]
          visit_date?: string
        }
        Relationships: []
      }
      meal_indicators: {
        Row: {
          actual: number | null
          baseline: number | null
          code: string
          created_at: string
          created_by: string | null
          created_by_name: string | null
          data_source: string | null
          department_code: string | null
          description: string | null
          id: string
          measurement_method: string | null
          name: string
          project_code: string | null
          reporting_frequency: string | null
          reporting_period: string | null
          responsible_department: string | null
          results_item_id: string | null
          target: number | null
          unit: string | null
          updated_at: string
          verification_status: Database["public"]["Enums"]["meal_verification_status"]
        }
        ComputedFields: never
        Insert: {
          actual?: number | null
          baseline?: number | null
          code: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          data_source?: string | null
          department_code?: string | null
          description?: string | null
          id?: string
          measurement_method?: string | null
          name: string
          project_code?: string | null
          reporting_frequency?: string | null
          reporting_period?: string | null
          responsible_department?: string | null
          results_item_id?: string | null
          target?: number | null
          unit?: string | null
          updated_at?: string
          verification_status?: Database["public"]["Enums"]["meal_verification_status"]
        }
        Update: {
          actual?: number | null
          baseline?: number | null
          code?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          data_source?: string | null
          department_code?: string | null
          description?: string | null
          id?: string
          measurement_method?: string | null
          name?: string
          project_code?: string | null
          reporting_frequency?: string | null
          reporting_period?: string | null
          responsible_department?: string | null
          results_item_id?: string | null
          target?: number | null
          unit?: string | null
          updated_at?: string
          verification_status?: Database["public"]["Enums"]["meal_verification_status"]
        }
        Relationships: [
          {
            foreignKeyName: "meal_indicators_results_item_id_fkey"
            columns: ["results_item_id"]
            isOneToOne: false
            referencedRelation: "meal_results_items"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_lessons: {
        Row: {
          created_at: string
          id: string
          implementation_challenges: string | null
          lessons_learned: string | null
          project_code: string | null
          recommendations: string | null
          recorded_by: string | null
          recorded_name: string | null
          reference: string
          replicable_practices: string | null
          status: Database["public"]["Enums"]["meal_lesson_status"]
          successful_approaches: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          implementation_challenges?: string | null
          lessons_learned?: string | null
          project_code?: string | null
          recommendations?: string | null
          recorded_by?: string | null
          recorded_name?: string | null
          reference: string
          replicable_practices?: string | null
          status?: Database["public"]["Enums"]["meal_lesson_status"]
          successful_approaches?: string | null
          title: string
        }
        Update: {
          created_at?: string
          id?: string
          implementation_challenges?: string | null
          lessons_learned?: string | null
          project_code?: string | null
          recommendations?: string | null
          recorded_by?: string | null
          recorded_name?: string | null
          reference?: string
          replicable_practices?: string | null
          status?: Database["public"]["Enums"]["meal_lesson_status"]
          successful_approaches?: string | null
          title?: string
        }
        Relationships: []
      }
      meal_programme_reports: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          data_sources: NonNullable<Json>
          generated_by: string | null
          generated_name: string | null
          id: string
          period_end: string | null
          period_start: string | null
          published_at: string | null
          reference: string
          report_type: string
          status: Database["public"]["Enums"]["meal_report_status"]
          summary: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          data_sources?: NonNullable<Json>
          generated_by?: string | null
          generated_name?: string | null
          id?: string
          period_end?: string | null
          period_start?: string | null
          published_at?: string | null
          reference: string
          report_type: string
          status?: Database["public"]["Enums"]["meal_report_status"]
          summary?: string | null
          title: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          data_sources?: NonNullable<Json>
          generated_by?: string | null
          generated_name?: string | null
          id?: string
          period_end?: string | null
          period_start?: string | null
          published_at?: string | null
          reference?: string
          report_type?: string
          status?: Database["public"]["Enums"]["meal_report_status"]
          summary?: string | null
          title?: string
        }
        Relationships: []
      }
      meal_results_items: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          created_by_name: string | null
          department_code: string | null
          description: string | null
          id: string
          level: Database["public"]["Enums"]["meal_results_level"]
          parent_id: string | null
          project_code: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          department_code?: string | null
          description?: string | null
          id?: string
          level: Database["public"]["Enums"]["meal_results_level"]
          parent_id?: string | null
          project_code?: string | null
          title: string
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          department_code?: string | null
          description?: string | null
          id?: string
          level?: Database["public"]["Enums"]["meal_results_level"]
          parent_id?: string | null
          project_code?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_results_items_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "meal_results_items"
            referencedColumns: ["id"]
          },
        ]
      }
      ops_asset_events: {
        Row: {
          asset_id: string
          condition: string | null
          cost: number
          created_at: string
          created_by: string | null
          details: string | null
          document: NonNullable<Json>
          event_date: string
          event_type: string
          from_holder: string | null
          id: string
          recorded_by_name: string | null
          to_holder_name: string | null
          to_location: string | null
          to_staff_id: string | null
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          condition?: string | null
          cost?: number
          created_at?: string
          created_by?: string | null
          details?: string | null
          document?: NonNullable<Json>
          event_date?: string
          event_type: string
          from_holder?: string | null
          id?: string
          recorded_by_name?: string | null
          to_holder_name?: string | null
          to_location?: string | null
          to_staff_id?: string | null
        }
        Update: {
          asset_id?: string
          condition?: string | null
          cost?: number
          created_at?: string
          created_by?: string | null
          details?: string | null
          document?: NonNullable<Json>
          event_date?: string
          event_type?: string
          from_holder?: string | null
          id?: string
          recorded_by_name?: string | null
          to_holder_name?: string | null
          to_location?: string | null
          to_staff_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ops_asset_events_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "ops_assets"
            referencedColumns: ["id"]
          },
        ]
      }
      ops_assets: {
        Row: {
          asset_tag: string
          assigned_name: string | null
          assigned_staff_id: string | null
          category: string
          condition: string
          created_at: string
          created_by: string | null
          created_by_name: string | null
          currency: string
          department_code: string | null
          description: string | null
          disposal_date: string | null
          disposal_method: string | null
          disposal_value: number | null
          finance_reference: string | null
          id: string
          location: string | null
          name: string
          purchase_cost: number
          purchase_date: string | null
          status: string
          updated_at: string
          warranty_expiry: string | null
          warranty_provider: string | null
        }
        ComputedFields: never
        Insert: {
          asset_tag?: string
          assigned_name?: string | null
          assigned_staff_id?: string | null
          category: string
          condition?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          currency?: string
          department_code?: string | null
          description?: string | null
          disposal_date?: string | null
          disposal_method?: string | null
          disposal_value?: number | null
          finance_reference?: string | null
          id?: string
          location?: string | null
          name: string
          purchase_cost?: number
          purchase_date?: string | null
          status?: string
          updated_at?: string
          warranty_expiry?: string | null
          warranty_provider?: string | null
        }
        Update: {
          asset_tag?: string
          assigned_name?: string | null
          assigned_staff_id?: string | null
          category?: string
          condition?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          currency?: string
          department_code?: string | null
          description?: string | null
          disposal_date?: string | null
          disposal_method?: string | null
          disposal_value?: number | null
          finance_reference?: string | null
          id?: string
          location?: string | null
          name?: string
          purchase_cost?: number
          purchase_date?: string | null
          status?: string
          updated_at?: string
          warranty_expiry?: string | null
          warranty_provider?: string | null
        }
        Relationships: []
      }
      ops_contracts: {
        Row: {
          auto_renewal: boolean
          contract_type: string
          counterparty_contact: string | null
          counterparty_name: string
          created_at: string
          created_by: string | null
          created_by_name: string | null
          currency: string
          documents: NonNullable<Json>
          end_date: string | null
          finance_reference: string | null
          id: string
          notes: string | null
          owner_name: string | null
          owner_staff_id: string | null
          parties: NonNullable<Json>
          reference: string
          renewal_notice_days: number
          responsible_department: string
          start_date: string
          status: string
          supplier_id: string | null
          title: string
          updated_at: string
          value: number
        }
        ComputedFields: never
        Insert: {
          auto_renewal?: boolean
          contract_type?: string
          counterparty_contact?: string | null
          counterparty_name: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          currency?: string
          documents?: NonNullable<Json>
          end_date?: string | null
          finance_reference?: string | null
          id?: string
          notes?: string | null
          owner_name?: string | null
          owner_staff_id?: string | null
          parties?: NonNullable<Json>
          reference?: string
          renewal_notice_days?: number
          responsible_department: string
          start_date: string
          status?: string
          supplier_id?: string | null
          title: string
          updated_at?: string
          value?: number
        }
        Update: {
          auto_renewal?: boolean
          contract_type?: string
          counterparty_contact?: string | null
          counterparty_name?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          currency?: string
          documents?: NonNullable<Json>
          end_date?: string | null
          finance_reference?: string | null
          id?: string
          notes?: string | null
          owner_name?: string | null
          owner_staff_id?: string | null
          parties?: NonNullable<Json>
          reference?: string
          renewal_notice_days?: number
          responsible_department?: string
          start_date?: string
          status?: string
          supplier_id?: string | null
          title?: string
          updated_at?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "ops_contracts_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "ops_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      ops_drivers: {
        Row: {
          created_at: string
          created_by: string | null
          created_by_name: string | null
          full_name: string
          id: string
          license_class: string | null
          license_expiry: string | null
          license_number: string
          notes: string | null
          phone: string | null
          reference: string
          staff_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          full_name: string
          id?: string
          license_class?: string | null
          license_expiry?: string | null
          license_number: string
          notes?: string | null
          phone?: string | null
          reference?: string
          staff_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          full_name?: string
          id?: string
          license_class?: string | null
          license_expiry?: string | null
          license_number?: string
          notes?: string | null
          phone?: string | null
          reference?: string
          staff_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      ops_fuel_records: {
        Row: {
          cost: number
          created_at: string
          created_by: string | null
          fuel_date: string
          id: string
          litres: number
          odometer_km: number | null
          recorded_by_name: string | null
          station: string | null
          trip_id: string | null
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          cost?: number
          created_at?: string
          created_by?: string | null
          fuel_date?: string
          id?: string
          litres: number
          odometer_km?: number | null
          recorded_by_name?: string | null
          station?: string | null
          trip_id?: string | null
          vehicle_id: string
        }
        Update: {
          cost?: number
          created_at?: string
          created_by?: string | null
          fuel_date?: string
          id?: string
          litres?: number
          odometer_km?: number | null
          recorded_by_name?: string | null
          station?: string | null
          trip_id?: string | null
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ops_fuel_records_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "ops_trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ops_fuel_records_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "ops_vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      ops_inventory_items: {
        Row: {
          category: string
          created_at: string
          created_by: string | null
          created_by_name: string | null
          id: string
          item_code: string
          location: string | null
          minimum_stock: number
          name: string
          quantity_on_hand: number
          reorder_alert: boolean
          reorder_alerted_at: string | null
          unit: string
          unit_cost: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          item_code?: string
          location?: string | null
          minimum_stock?: number
          name: string
          quantity_on_hand?: number
          reorder_alert?: boolean
          reorder_alerted_at?: string | null
          unit?: string
          unit_cost?: number
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          item_code?: string
          location?: string | null
          minimum_stock?: number
          name?: string
          quantity_on_hand?: number
          reorder_alert?: boolean
          reorder_alerted_at?: string | null
          unit?: string
          unit_cost?: number
          updated_at?: string
        }
        Relationships: []
      }
      ops_inventory_movements: {
        Row: {
          balance_after: number | null
          counterparty: string | null
          created_at: string
          created_by: string | null
          id: string
          item_id: string
          movement_date: string
          movement_type: string
          quantity: number
          reason: string | null
          recipient_staff_id: string | null
          recorded_by_name: string | null
          reference: string | null
        }
        ComputedFields: never
        Insert: {
          balance_after?: number | null
          counterparty?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          item_id: string
          movement_date?: string
          movement_type: string
          quantity: number
          reason?: string | null
          recipient_staff_id?: string | null
          recorded_by_name?: string | null
          reference?: string | null
        }
        Update: {
          balance_after?: number | null
          counterparty?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          item_id?: string
          movement_date?: string
          movement_type?: string
          quantity?: number
          reason?: string | null
          recipient_staff_id?: string | null
          recorded_by_name?: string | null
          reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ops_inventory_movements_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "ops_inventory_items"
            referencedColumns: ["id"]
          },
        ]
      }
      ops_meeting_actions: {
        Row: {
          completed_at: string | null
          completion_note: string | null
          created_at: string
          created_by: string | null
          description: string
          due_date: string
          id: string
          meeting_id: string | null
          owner_name: string
          owner_staff_id: string | null
          reference: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          completion_note?: string | null
          created_at?: string
          created_by?: string | null
          description: string
          due_date: string
          id?: string
          meeting_id?: string | null
          owner_name: string
          owner_staff_id?: string | null
          reference?: string
          status?: string
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          completion_note?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          due_date?: string
          id?: string
          meeting_id?: string | null
          owner_name?: string
          owner_staff_id?: string | null
          reference?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ops_meeting_actions_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "ops_meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      ops_meetings: {
        Row: {
          agenda: string | null
          chair_name: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          decisions: string | null
          department_code: string | null
          end_time: string | null
          id: string
          invitations_sent_at: string | null
          location: string | null
          meeting_date: string
          meeting_type: string
          minuted_at: string | null
          minutes: string | null
          participants: NonNullable<Json>
          reference: string
          secretary_name: string | null
          start_time: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agenda?: string | null
          chair_name?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          decisions?: string | null
          department_code?: string | null
          end_time?: string | null
          id?: string
          invitations_sent_at?: string | null
          location?: string | null
          meeting_date: string
          meeting_type?: string
          minuted_at?: string | null
          minutes?: string | null
          participants?: NonNullable<Json>
          reference?: string
          secretary_name?: string | null
          start_time?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          agenda?: string | null
          chair_name?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          decisions?: string | null
          department_code?: string | null
          end_time?: string | null
          id?: string
          invitations_sent_at?: string | null
          location?: string | null
          meeting_date?: string
          meeting_type?: string
          minuted_at?: string | null
          minutes?: string | null
          participants?: NonNullable<Json>
          reference?: string
          secretary_name?: string | null
          start_time?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      ops_policies: {
        Row: {
          approval_status: string
          approved_at: string | null
          approved_by_name: string | null
          category: string
          change_note: string | null
          content: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          effective_date: string | null
          id: string
          owner_name: string | null
          reference: string
          requires_acknowledgement: boolean
          responsible_department: string
          review_date: string | null
          summary: string | null
          title: string
          updated_at: string
          version: string
        }
        ComputedFields: never
        Insert: {
          approval_status?: string
          approved_at?: string | null
          approved_by_name?: string | null
          category?: string
          change_note?: string | null
          content?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          effective_date?: string | null
          id?: string
          owner_name?: string | null
          reference?: string
          requires_acknowledgement?: boolean
          responsible_department: string
          review_date?: string | null
          summary?: string | null
          title: string
          updated_at?: string
          version?: string
        }
        Update: {
          approval_status?: string
          approved_at?: string | null
          approved_by_name?: string | null
          category?: string
          change_note?: string | null
          content?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          effective_date?: string | null
          id?: string
          owner_name?: string | null
          reference?: string
          requires_acknowledgement?: boolean
          responsible_department?: string
          review_date?: string | null
          summary?: string | null
          title?: string
          updated_at?: string
          version?: string
        }
        Relationships: []
      }
      ops_policy_acknowledgements: {
        Row: {
          acknowledged_at: string
          id: string
          policy_id: string
          policy_version: string
          staff_id: string | null
          staff_name: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string
          id?: string
          policy_id: string
          policy_version: string
          staff_id?: string | null
          staff_name?: string | null
          user_id?: string
        }
        Update: {
          acknowledged_at?: string
          id?: string
          policy_id?: string
          policy_version?: string
          staff_id?: string | null
          staff_name?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ops_policy_acknowledgements_policy_id_fkey"
            columns: ["policy_id"]
            isOneToOne: false
            referencedRelation: "ops_policies"
            referencedColumns: ["id"]
          },
        ]
      }
      ops_policy_versions: {
        Row: {
          approval_status: string
          change_note: string | null
          content: string | null
          created_at: string
          id: string
          policy_id: string
          recorded_by_name: string | null
          version: string
        }
        ComputedFields: never
        Insert: {
          approval_status: string
          change_note?: string | null
          content?: string | null
          created_at?: string
          id?: string
          policy_id: string
          recorded_by_name?: string | null
          version: string
        }
        Update: {
          approval_status?: string
          change_note?: string | null
          content?: string | null
          created_at?: string
          id?: string
          policy_id?: string
          recorded_by_name?: string | null
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "ops_policy_versions_policy_id_fkey"
            columns: ["policy_id"]
            isOneToOne: false
            referencedRelation: "ops_policies"
            referencedColumns: ["id"]
          },
        ]
      }
      ops_procurement_requests: {
        Row: {
          approval_reference: string | null
          budget_confirmed_amount: number | null
          budget_reference: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          currency: string
          department_code: string | null
          description: string | null
          documents: NonNullable<Json>
          estimated_cost: number
          goods_received_at: string | null
          goods_received_note: string | null
          history: NonNullable<Json>
          id: string
          invoice_amount: number | null
          invoice_date: string | null
          invoice_number: string | null
          operations_comment: string | null
          payment_date: string | null
          payment_reference: string | null
          purchase_order_no: string | null
          purchase_order_value: number | null
          reference: string
          rejection_reason: string | null
          requested_by_name: string | null
          requested_by_staff_id: string | null
          stage: string
          supplier_id: string | null
          supplier_name: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approval_reference?: string | null
          budget_confirmed_amount?: number | null
          budget_reference?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          currency?: string
          department_code?: string | null
          description?: string | null
          documents?: NonNullable<Json>
          estimated_cost: number
          goods_received_at?: string | null
          goods_received_note?: string | null
          history?: NonNullable<Json>
          id?: string
          invoice_amount?: number | null
          invoice_date?: string | null
          invoice_number?: string | null
          operations_comment?: string | null
          payment_date?: string | null
          payment_reference?: string | null
          purchase_order_no?: string | null
          purchase_order_value?: number | null
          reference?: string
          rejection_reason?: string | null
          requested_by_name?: string | null
          requested_by_staff_id?: string | null
          stage?: string
          supplier_id?: string | null
          supplier_name?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          approval_reference?: string | null
          budget_confirmed_amount?: number | null
          budget_reference?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          currency?: string
          department_code?: string | null
          description?: string | null
          documents?: NonNullable<Json>
          estimated_cost?: number
          goods_received_at?: string | null
          goods_received_note?: string | null
          history?: NonNullable<Json>
          id?: string
          invoice_amount?: number | null
          invoice_date?: string | null
          invoice_number?: string | null
          operations_comment?: string | null
          payment_date?: string | null
          payment_reference?: string | null
          purchase_order_no?: string | null
          purchase_order_value?: number | null
          reference?: string
          rejection_reason?: string | null
          requested_by_name?: string | null
          requested_by_staff_id?: string | null
          stage?: string
          supplier_id?: string | null
          supplier_name?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ops_procurement_requests_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "ops_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      ops_suppliers: {
        Row: {
          address: string | null
          contact_person: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          documents: NonNullable<Json>
          email: string | null
          id: string
          name: string
          performance_notes: string | null
          performance_rating: number | null
          phone: string | null
          reference: string
          registration_body: string | null
          registration_number: string | null
          services: string
          status: string
          tax_number: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          contact_person?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          documents?: NonNullable<Json>
          email?: string | null
          id?: string
          name: string
          performance_notes?: string | null
          performance_rating?: number | null
          phone?: string | null
          reference?: string
          registration_body?: string | null
          registration_number?: string | null
          services?: string
          status?: string
          tax_number?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          contact_person?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          documents?: NonNullable<Json>
          email?: string | null
          id?: string
          name?: string
          performance_notes?: string | null
          performance_rating?: number | null
          phone?: string | null
          reference?: string
          registration_body?: string | null
          registration_number?: string | null
          services?: string
          status?: string
          tax_number?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      ops_trips: {
        Row: {
          approved_by_name: string | null
          created_at: string
          created_by: string | null
          decision_note: string | null
          department_code: string | null
          departure_at: string
          destination: string
          distance_km: number | null
          driver_id: string | null
          end_km: number | null
          id: string
          passengers: number
          purpose: string
          reference: string
          requested_by_name: string | null
          requested_by_staff_id: string | null
          return_at: string | null
          start_km: number | null
          status: string
          updated_at: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          approved_by_name?: string | null
          created_at?: string
          created_by?: string | null
          decision_note?: string | null
          department_code?: string | null
          departure_at: string
          destination: string
          distance_km?: number | null
          driver_id?: string | null
          end_km?: number | null
          id?: string
          passengers?: number
          purpose: string
          reference?: string
          requested_by_name?: string | null
          requested_by_staff_id?: string | null
          return_at?: string | null
          start_km?: number | null
          status?: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Update: {
          approved_by_name?: string | null
          created_at?: string
          created_by?: string | null
          decision_note?: string | null
          department_code?: string | null
          departure_at?: string
          destination?: string
          distance_km?: number | null
          driver_id?: string | null
          end_km?: number | null
          id?: string
          passengers?: number
          purpose?: string
          reference?: string
          requested_by_name?: string | null
          requested_by_staff_id?: string | null
          return_at?: string | null
          start_km?: number | null
          status?: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ops_trips_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "ops_drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ops_trips_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "ops_vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      ops_vehicle_maintenance: {
        Row: {
          cost: number
          created_at: string
          created_by: string | null
          created_by_name: string | null
          description: string | null
          id: string
          maintenance_type: string
          next_service_date: string | null
          next_service_km: number | null
          odometer_km: number | null
          provider: string | null
          reference: string
          service_date: string
          status: string
          updated_at: string
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          cost?: number
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          description?: string | null
          id?: string
          maintenance_type?: string
          next_service_date?: string | null
          next_service_km?: number | null
          odometer_km?: number | null
          provider?: string | null
          reference?: string
          service_date?: string
          status?: string
          updated_at?: string
          vehicle_id: string
        }
        Update: {
          cost?: number
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          description?: string | null
          id?: string
          maintenance_type?: string
          next_service_date?: string | null
          next_service_km?: number | null
          odometer_km?: number | null
          provider?: string | null
          reference?: string
          service_date?: string
          status?: string
          updated_at?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ops_vehicle_maintenance_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "ops_vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      ops_vehicles: {
        Row: {
          allocated_department: string | null
          allocated_to_name: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          driver_id: string | null
          fuel_type: string
          id: string
          insurance_expiry: string | null
          make_model: string
          next_service_date: string | null
          next_service_km: number | null
          odometer_km: number
          reference: string
          registration_number: string
          status: string
          updated_at: string
          vehicle_type: string
        }
        ComputedFields: never
        Insert: {
          allocated_department?: string | null
          allocated_to_name?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          driver_id?: string | null
          fuel_type?: string
          id?: string
          insurance_expiry?: string | null
          make_model: string
          next_service_date?: string | null
          next_service_km?: number | null
          odometer_km?: number
          reference?: string
          registration_number: string
          status?: string
          updated_at?: string
          vehicle_type?: string
        }
        Update: {
          allocated_department?: string | null
          allocated_to_name?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          driver_id?: string | null
          fuel_type?: string
          id?: string
          insurance_expiry?: string | null
          make_model?: string
          next_service_date?: string | null
          next_service_km?: number | null
          odometer_km?: number
          reference?: string
          registration_number?: string
          status?: string
          updated_at?: string
          vehicle_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "ops_vehicles_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "ops_drivers"
            referencedColumns: ["id"]
          },
        ]
      }
      vlc_activities: {
        Row: {
          challenges: string | null
          completion_date: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          description: string | null
          due_date: string | null
          expected_deliverables: string | null
          expected_outcome: string | null
          finance_reference: string | null
          id: string
          meal_reference: string | null
          programme_id: string | null
          progress: number
          progress_requested_at: string | null
          progress_update_requested: boolean
          reference: string
          required_resources: string | null
          responsible_name: string | null
          responsible_staff_id: string | null
          review_comment: string | null
          start_date: string | null
          status: string
          supporting_team: string | null
          title: string
          updated_at: string
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          challenges?: string | null
          completion_date?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          description?: string | null
          due_date?: string | null
          expected_deliverables?: string | null
          expected_outcome?: string | null
          finance_reference?: string | null
          id?: string
          meal_reference?: string | null
          programme_id?: string | null
          progress?: number
          progress_requested_at?: string | null
          progress_update_requested?: boolean
          reference?: string
          required_resources?: string | null
          responsible_name?: string | null
          responsible_staff_id?: string | null
          review_comment?: string | null
          start_date?: string | null
          status?: string
          supporting_team?: string | null
          title: string
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          challenges?: string | null
          completion_date?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          description?: string | null
          due_date?: string | null
          expected_deliverables?: string | null
          expected_outcome?: string | null
          finance_reference?: string | null
          id?: string
          meal_reference?: string | null
          programme_id?: string | null
          progress?: number
          progress_requested_at?: string | null
          progress_update_requested?: boolean
          reference?: string
          required_resources?: string | null
          responsible_name?: string | null
          responsible_staff_id?: string | null
          review_comment?: string | null
          start_date?: string | null
          status?: string
          supporting_team?: string | null
          title?: string
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vlc_activities_programme_id_fkey"
            columns: ["programme_id"]
            isOneToOne: false
            referencedRelation: "vlc_programmes"
            referencedColumns: ["id"]
          },
        ]
      }
      vlc_deliverables: {
        Row: {
          activity_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          evidence: NonNullable<Json>
          evidence_note: string | null
          id: string
          owner_name: string | null
          owner_staff_id: string | null
          programme_id: string | null
          reference: string
          review_comment: string | null
          status: string
          submitted_at: string | null
          submitted_by_staff_id: string | null
          title: string
          updated_at: string
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          activity_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          evidence?: NonNullable<Json>
          evidence_note?: string | null
          id?: string
          owner_name?: string | null
          owner_staff_id?: string | null
          programme_id?: string | null
          reference?: string
          review_comment?: string | null
          status?: string
          submitted_at?: string | null
          submitted_by_staff_id?: string | null
          title: string
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          activity_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          evidence?: NonNullable<Json>
          evidence_note?: string | null
          id?: string
          owner_name?: string | null
          owner_staff_id?: string | null
          programme_id?: string | null
          reference?: string
          review_comment?: string | null
          status?: string
          submitted_at?: string | null
          submitted_by_staff_id?: string | null
          title?: string
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vlc_deliverables_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "vlc_activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vlc_deliverables_programme_id_fkey"
            columns: ["programme_id"]
            isOneToOne: false
            referencedRelation: "vlc_programmes"
            referencedColumns: ["id"]
          },
        ]
      }
      vlc_field_reports: {
        Row: {
          achievements: string | null
          activity_id: string | null
          challenges: string | null
          created_at: string
          created_by: string | null
          evidence: NonNullable<Json>
          id: string
          location: string | null
          participants_count: number | null
          programme_id: string | null
          reference: string
          report_type: string
          reporting_date: string
          review_comment: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          submitted_by_name: string | null
          submitted_by_staff_id: string | null
          summary: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          achievements?: string | null
          activity_id?: string | null
          challenges?: string | null
          created_at?: string
          created_by?: string | null
          evidence?: NonNullable<Json>
          id?: string
          location?: string | null
          participants_count?: number | null
          programme_id?: string | null
          reference?: string
          report_type: string
          reporting_date?: string
          review_comment?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_by_name?: string | null
          submitted_by_staff_id?: string | null
          summary?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          achievements?: string | null
          activity_id?: string | null
          challenges?: string | null
          created_at?: string
          created_by?: string | null
          evidence?: NonNullable<Json>
          id?: string
          location?: string | null
          participants_count?: number | null
          programme_id?: string | null
          reference?: string
          report_type?: string
          reporting_date?: string
          review_comment?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_by_name?: string | null
          submitted_by_staff_id?: string | null
          summary?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "vlc_field_reports_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "vlc_activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vlc_field_reports_programme_id_fkey"
            columns: ["programme_id"]
            isOneToOne: false
            referencedRelation: "vlc_programmes"
            referencedColumns: ["id"]
          },
        ]
      }
      vlc_programmes: {
        Row: {
          created_at: string
          created_by: string | null
          created_by_name: string | null
          description: string | null
          end_date: string | null
          expected_outputs: string | null
          finance_reference: string | null
          id: string
          kind: string
          meal_reference: string | null
          objectives: string | null
          reference: string
          responsible_name: string | null
          responsible_staff_id: string | null
          start_date: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          description?: string | null
          end_date?: string | null
          expected_outputs?: string | null
          finance_reference?: string | null
          id?: string
          kind?: string
          meal_reference?: string | null
          objectives?: string | null
          reference?: string
          responsible_name?: string | null
          responsible_staff_id?: string | null
          start_date?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          description?: string | null
          end_date?: string | null
          expected_outputs?: string | null
          finance_reference?: string | null
          id?: string
          kind?: string
          meal_reference?: string | null
          objectives?: string | null
          reference?: string
          responsible_name?: string | null
          responsible_staff_id?: string | null
          start_date?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      vlc_trainings: {
        Row: {
          activity_id: string | null
          attendees: NonNullable<Json>
          category: string
          created_at: string
          created_by: string | null
          evaluation_notes: string | null
          evaluation_score: number | null
          facilitator_name: string | null
          facilitator_staff_id: string | null
          id: string
          location: string | null
          materials: NonNullable<Json>
          outcomes: string | null
          programme_id: string | null
          reference: string
          title: string
          training_date: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activity_id?: string | null
          attendees?: NonNullable<Json>
          category: string
          created_at?: string
          created_by?: string | null
          evaluation_notes?: string | null
          evaluation_score?: number | null
          facilitator_name?: string | null
          facilitator_staff_id?: string | null
          id?: string
          location?: string | null
          materials?: NonNullable<Json>
          outcomes?: string | null
          programme_id?: string | null
          reference?: string
          title: string
          training_date: string
          updated_at?: string
        }
        Update: {
          activity_id?: string | null
          attendees?: NonNullable<Json>
          category?: string
          created_at?: string
          created_by?: string | null
          evaluation_notes?: string | null
          evaluation_score?: number | null
          facilitator_name?: string | null
          facilitator_staff_id?: string | null
          id?: string
          location?: string | null
          materials?: NonNullable<Json>
          outcomes?: string | null
          programme_id?: string | null
          reference?: string
          title?: string
          training_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "vlc_trainings_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "vlc_activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vlc_trainings_programme_id_fkey"
            columns: ["programme_id"]
            isOneToOne: false
            referencedRelation: "vlc_programmes"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_my_invitation: { Args: Record<PropertyKey, never>; Returns: Json }
      emis_admin_reporting_relationships: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      emis_attendance_config: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      emis_attendance_correction: {
        Args: {
          p_attendance_id?: string
          p_field?: string
          p_new_value?: string
          p_old_value?: string
          p_reason?: string
          p_session_id?: string
          p_staff_id?: string
        }
        Returns: Json
      }
      emis_attendance_create_exception: {
        Args: {
          p_description?: string
          p_end_at?: string
          p_exception_type?: string
          p_start_at?: string
        }
        Returns: Json
      }
      emis_attendance_decide_exception: {
        Args: {
          p_approve?: boolean
          p_exception_id?: string
          p_reason?: string
        }
        Returns: Json
      }
      emis_attendance_heartbeat: {
        Args: { p_accuracy?: number; p_lat?: number; p_lng?: number }
        Returns: Json
      }
      emis_attendance_hr_overview: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      emis_attendance_hr_report: {
        Args: { p_from?: string; p_to?: string }
        Returns: Json
      }
      emis_attendance_location_events: {
        Args: { p_session_id?: string }
        Returns: Json
      }
      emis_attendance_my_exceptions: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      emis_attendance_my_session: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      emis_attendance_open_session: {
        Args: {
          p_lat?: number
          p_lng?: number
          p_location_id?: string
          p_qr_event_id?: string
          p_staff_id?: string
        }
        Returns: Json
      }
      emis_attendance_update_config: {
        Args: {
          p_enable_gps_monitoring?: boolean
          p_enable_knock_off?: boolean
          p_knock_off_minutes?: number
          p_org_timezone?: string
          p_working_end?: string
          p_working_start?: string
        }
        Returns: Json
      }
      emis_attendance_verify_gps_and_submit: {
        Args: {
          p_accuracy?: number
          p_attendance_date: string
          p_existing_id?: string
          p_lat: number
          p_lng: number
          p_remarks: string
          p_signature: string
          p_staff_id: string
          p_time_in: string
          p_time_out: string
        }
        Returns: Json
      }
      emis_can_create_work: {
        Args: { p_category: string; p_department: string; p_region: string }
        Returns: boolean
      }
      emis_can_edit_work: {
        Args: {
          p_assignee: string
          p_category: string
          p_creator: string
          p_department: string
          p_owner: string
          p_region: string
        }
        Returns: boolean
      }
      emis_can_edit_work_id: { Args: { p_work_id: string }; Returns: boolean }
      emis_can_read_signed_document: {
        Args: { p_id: string; p_type: string }
        Returns: boolean
      }
      emis_can_read_work: {
        Args: {
          p_assignee: string
          p_category: string
          p_creator: string
          p_department: string
          p_owner: string
          p_region: string
        }
        Returns: boolean
      }
      emis_can_read_work_id: { Args: { p_work_id: string }; Returns: boolean }
      emis_create_content_deliverable: {
        Args: {
          p_assigned_to_staff_id: string
          p_client_request_id: string
          p_content_id: string
          p_deliverable_type: string
          p_language: string
        }
        Returns: Json
      }
      emis_current_dashboard_key: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      emis_current_managed_department: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      emis_current_staff_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      emis_document_signature: {
        Args: { p_id: string; p_type: string }
        Returns: Json
      }
      emis_executive_task_exclusions: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      emis_field_is_national_coordinator: {
        Args: { _uid: string }
        Returns: boolean
      }
      emis_field_staff_id_for_auth: { Args: { _uid: string }; Returns: string }
      emis_has_permission: {
        Args: {
          p_category?: string
          p_department?: string
          p_permission: string
          p_region?: string
        }
        Returns: boolean
      }
      emis_haversine_m: {
        Args: { lat1: number; lat2: number; lng1: number; lng2: number }
        Returns: number
      }
      emis_hr_save: { Args: { p_action: string; p_data: Json }; Returns: Json }
      emis_hr_workspace: { Args: Record<PropertyKey, never>; Returns: Json }
      emis_inbox_action: { Args: { op: string; payload?: Json }; Returns: Json }
      emis_inbox_file: {
        Args: { p_path: string; p_upload?: boolean }
        Returns: boolean
      }
      emis_is_system_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      emis_jira_apply_inbound: {
        Args: {
          p_event_id?: string
          p_fields: Json
          p_issue_key: string
          p_remote_updated?: string
        }
        Returns: Json
      }
      emis_jira_claim_pending: {
        Args: { p_limit?: number }
        Returns: {
          jira_issue_key: string
          retry_count: number
          task_id: string
        }[]
      }
      emis_jira_mark_failed: {
        Args: { p_error: string; p_max?: number; p_task: string }
        Returns: undefined
      }
      emis_jira_mark_synced: {
        Args: {
          p_event?: string
          p_issue_id: string
          p_issue_key: string
          p_project: string
          p_task: string
        }
        Returns: undefined
      }
      emis_lead_inbox: { Args: { p_category: string }; Returns: Json }
      emis_link_enterprise_financial_request: {
        Args: {
          p_enterprise_request_id: string
          p_expected_version: number
          p_financial_request_id: string
        }
        Returns: Json
      }
      emis_mark_notification_read: {
        Args: { p_notification_id: string }
        Returns: boolean
      }
      emis_notification_action: {
        Args: { p_action: string; p_before?: string; p_id?: string }
        Returns: string
      }
      emis_personal_history: {
        Args: { p_action?: string; p_entries?: string[]; p_section: string }
        Returns: string[]
      }
      emis_qr_admin_locations: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      emis_qr_issue: { Args: { p_location_id: string }; Returns: Json }
      emis_qr_register: {
        Args: {
          p_accuracy: number
          p_exception?: string
          p_lat: number
          p_lng: number
          p_nonce: string
          p_signature: string
        }
        Returns: Json
      }
      emis_qr_reporting: {
        Args: { p_from?: string; p_to?: string }
        Returns: Json
      }
      emis_record_enrollment_decision: {
        Args: {
          p_application_id: string
          p_decision: string
          p_idempotency_key: string
          p_reason: string
        }
        Returns: {
          created: boolean
          decision_id: string
          learner_id: string
        }[]
      }
      emis_record_financial_action: {
        Args: {
          p_action: string
          p_expected_version: number
          p_external_evidence_ref?: string
          p_idempotency_key: string
          p_reason: string
          p_request_id: string
        }
        Returns: Json
      }
      emis_reporting_save: {
        Args: { p_action: string; p_data: Json }
        Returns: Json
      }
      emis_reporting_workspace: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      emis_sign_document: {
        Args: {
          p_decision?: string
          p_hash?: string
          p_id: string
          p_image: string
          p_name?: string
          p_provider?: string
          p_provider_reference?: string
          p_signature_type?: string
          p_title?: string
          p_type: string
        }
        Returns: Json
      }
      emis_task_comment: {
        Args: { p_action: string; p_data: Json; p_task: string }
        Returns: Json
      }
      emis_update_application: {
        Args: {
          p_application_id: string
          p_expected_version: number
          p_note: string
          p_status: string
        }
        Returns: {
          applicant_name: string
          application_id: string
          application_summary: string
          client_request_id: string
          contact_email: string | null
          contact_phone: string | null
          created_at: string
          created_by_staff_id: string | null
          review_note: string | null
          status: string
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "emis_applications"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      ops_is_manager: { Args: Record<PropertyKey, never>; Returns: boolean }
      ops_is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      ops_my_name: { Args: Record<PropertyKey, never>; Returns: string }
      ops_my_staff_id: { Args: Record<PropertyKey, never>; Returns: string }
      vlc_current_staff_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      vlc_is_lead: { Args: Record<PropertyKey, never>; Returns: boolean }
      vlc_is_member: { Args: Record<PropertyKey, never>; Returns: boolean }
    }
    Enums: {
      meal_evaluation_type: "baseline" | "midline" | "endline"
      meal_feedback_status:
        | "open"
        | "in_progress"
        | "resolved"
        | "closed"
        | "escalated"
      meal_lesson_status: "draft" | "approved" | "implemented" | "closed"
      meal_report_status: "draft" | "submitted" | "approved" | "published"
      meal_results_level:
        | "goal"
        | "objective"
        | "outcome"
        | "output"
        | "activity"
      meal_review_status:
        | "draft"
        | "submitted"
        | "approved"
        | "returned"
        | "rejected"
      meal_verification_status: "pending" | "verified" | "rejected"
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
      meal_evaluation_type: ["baseline", "midline", "endline"],
      meal_feedback_status: [
        "open",
        "in_progress",
        "resolved",
        "closed",
        "escalated",
      ],
      meal_lesson_status: ["draft", "approved", "implemented", "closed"],
      meal_report_status: ["draft", "submitted", "approved", "published"],
      meal_results_level: [
        "goal",
        "objective",
        "outcome",
        "output",
        "activity",
      ],
      meal_review_status: [
        "draft",
        "submitted",
        "approved",
        "returned",
        "rejected",
      ],
      meal_verification_status: ["pending", "verified", "rejected"],
    },
  },
} as const
