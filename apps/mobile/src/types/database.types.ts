export type Json = string | number | boolean | null | {
    [key: string]: Json | undefined;
} | Json[];
export type Database = {
    __InternalSupabase: {
        PostgrestVersion: "14.18";
    };
    "public": {
        Tables: {
            "activity_events": {
                Row: {
                    "actor_id": string | null;
                    "created_at": string;
                    "entity_id": string | null;
                    "event_type": string;
                    "group_id": string;
                    "id": number;
                    "metadata": NonNullable<Json>;
                };
                ComputedFields: never;
                Insert: {
                    "actor_id"?: string | null;
                    "created_at"?: string;
                    "entity_id"?: string | null;
                    "event_type": string;
                    "group_id": string;
                    "id"?: never;
                    "metadata"?: NonNullable<Json>;
                };
                Update: {
                    "actor_id"?: string | null;
                    "created_at"?: string;
                    "entity_id"?: string | null;
                    "event_type"?: string;
                    "group_id"?: string;
                    "id"?: never;
                    "metadata"?: NonNullable<Json>;
                };
                Relationships: [
                    {
                        foreignKeyName: "activity_events_actor_id_fkey";
                        columns: [
                            "actor_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "activity_events_group_id_fkey";
                        columns: [
                            "group_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "groups";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "expense_payers": {
                Row: {
                    "amount_paid_paise": number;
                    "created_at": string;
                    "expense_id": string;
                    "id": string;
                    "user_id": string;
                };
                ComputedFields: never;
                Insert: {
                    "amount_paid_paise": number;
                    "created_at"?: string;
                    "expense_id": string;
                    "id"?: string;
                    "user_id": string;
                };
                Update: {
                    "amount_paid_paise"?: number;
                    "created_at"?: string;
                    "expense_id"?: string;
                    "id"?: string;
                    "user_id"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "expense_payers_expense_id_fkey";
                        columns: [
                            "expense_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "expenses";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "expense_payers_user_id_fkey";
                        columns: [
                            "user_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "expense_splits": {
                Row: {
                    "created_at": string;
                    "expense_id": string;
                    "id": string;
                    "input_value": number | null;
                    "share_amount_paise": number;
                    "user_id": string;
                };
                ComputedFields: never;
                Insert: {
                    "created_at"?: string;
                    "expense_id": string;
                    "id"?: string;
                    "input_value"?: number | null;
                    "share_amount_paise": number;
                    "user_id": string;
                };
                Update: {
                    "created_at"?: string;
                    "expense_id"?: string;
                    "id"?: string;
                    "input_value"?: number | null;
                    "share_amount_paise"?: number;
                    "user_id"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "expense_splits_expense_id_fkey";
                        columns: [
                            "expense_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "expenses";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "expense_splits_user_id_fkey";
                        columns: [
                            "user_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "expenses": {
                Row: {
                    "amount_paise": number;
                    "client_request_hash": string | null;
                    "client_request_id": string | null;
                    "created_at": string;
                    "created_by": string;
                    "currency": string;
                    "description": string;
                    "group_id": string;
                    "id": string;
                    "notes": string | null;
                    "paid_by": string;
                    "receipt_path": string | null;
                    "split_type": string;
                    "updated_at": string;
                    "voided_at": string | null;
                    "voided_by": string | null;
                };
                ComputedFields: never;
                Insert: {
                    "amount_paise": number;
                    "client_request_hash"?: string | null;
                    "client_request_id"?: string | null;
                    "created_at"?: string;
                    "created_by": string;
                    "currency"?: string;
                    "description": string;
                    "group_id": string;
                    "id"?: string;
                    "notes"?: string | null;
                    "paid_by": string;
                    "receipt_path"?: string | null;
                    "split_type": string;
                    "updated_at"?: string;
                    "voided_at"?: string | null;
                    "voided_by"?: string | null;
                };
                Update: {
                    "amount_paise"?: number;
                    "client_request_hash"?: string | null;
                    "client_request_id"?: string | null;
                    "created_at"?: string;
                    "created_by"?: string;
                    "currency"?: string;
                    "description"?: string;
                    "group_id"?: string;
                    "id"?: string;
                    "notes"?: string | null;
                    "paid_by"?: string;
                    "receipt_path"?: string | null;
                    "split_type"?: string;
                    "updated_at"?: string;
                    "voided_at"?: string | null;
                    "voided_by"?: string | null;
                };
                Relationships: [
                    {
                        foreignKeyName: "expenses_created_by_fkey";
                        columns: [
                            "created_by"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "expenses_group_id_fkey";
                        columns: [
                            "group_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "groups";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "expenses_paid_by_fkey";
                        columns: [
                            "paid_by"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "expenses_voided_by_fkey";
                        columns: [
                            "voided_by"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "group_invites": {
                Row: {
                    "created_at": string;
                    "created_by": string;
                    "expires_at": string;
                    "group_id": string;
                    "id": string;
                    "max_uses": number | null;
                    "revoked_at": string | null;
                    "token_hash": string;
                    "uses_count": number;
                    "require_usable_invite": undefined | null;
                };
                ComputedFields: "require_usable_invite";
                Insert: {
                    "created_at"?: string;
                    "created_by": string;
                    "expires_at": string;
                    "group_id": string;
                    "id"?: string;
                    "max_uses"?: number | null;
                    "revoked_at"?: string | null;
                    "token_hash": string;
                    "uses_count"?: number;
                };
                Update: {
                    "created_at"?: string;
                    "created_by"?: string;
                    "expires_at"?: string;
                    "group_id"?: string;
                    "id"?: string;
                    "max_uses"?: number | null;
                    "revoked_at"?: string | null;
                    "token_hash"?: string;
                    "uses_count"?: number;
                };
                Relationships: [
                    {
                        foreignKeyName: "group_invites_created_by_fkey";
                        columns: [
                            "created_by"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "group_invites_group_id_fkey";
                        columns: [
                            "group_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "groups";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "group_members": {
                Row: {
                    "ended_at": string | null;
                    "group_id": string;
                    "id": string;
                    "joined_at": string;
                    "role": string;
                    "status": string;
                    "updated_at": string;
                    "user_id": string;
                };
                ComputedFields: never;
                Insert: {
                    "ended_at"?: string | null;
                    "group_id": string;
                    "id"?: string;
                    "joined_at"?: string;
                    "role"?: string;
                    "status"?: string;
                    "updated_at"?: string;
                    "user_id": string;
                };
                Update: {
                    "ended_at"?: string | null;
                    "group_id"?: string;
                    "id"?: string;
                    "joined_at"?: string;
                    "role"?: string;
                    "status"?: string;
                    "updated_at"?: string;
                    "user_id"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "group_members_group_id_fkey";
                        columns: [
                            "group_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "groups";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "group_members_user_id_fkey";
                        columns: [
                            "user_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "groups": {
                Row: {
                    "archived_at": string | null;
                    "client_request_hash": string | null;
                    "client_request_id": string | null;
                    "created_at": string;
                    "created_by": string;
                    "currency": string;
                    "description": string | null;
                    "group_type": string;
                    "id": string;
                    "name": string;
                    "updated_at": string;
                };
                ComputedFields: never;
                Insert: {
                    "archived_at"?: string | null;
                    "client_request_hash"?: string | null;
                    "client_request_id"?: string | null;
                    "created_at"?: string;
                    "created_by": string;
                    "currency"?: string;
                    "description"?: string | null;
                    "group_type"?: string;
                    "id"?: string;
                    "name": string;
                    "updated_at"?: string;
                };
                Update: {
                    "archived_at"?: string | null;
                    "client_request_hash"?: string | null;
                    "client_request_id"?: string | null;
                    "created_at"?: string;
                    "created_by"?: string;
                    "currency"?: string;
                    "description"?: string | null;
                    "group_type"?: string;
                    "id"?: string;
                    "name"?: string;
                    "updated_at"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "groups_created_by_fkey";
                        columns: [
                            "created_by"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "payments": {
                Row: {
                    "amount_paise": number;
                    "client_request_id": string | null;
                    "confirmed_at": string | null;
                    "created_at": string;
                    "created_by": string;
                    "currency": string;
                    "from_user_id": string;
                    "group_id": string;
                    "id": string;
                    "method": string;
                    "note": string | null;
                    "status": string;
                    "to_user_id": string;
                    "updated_at": string;
                };
                ComputedFields: never;
                Insert: {
                    "amount_paise": number;
                    "client_request_id"?: string | null;
                    "confirmed_at"?: string | null;
                    "created_at"?: string;
                    "created_by": string;
                    "currency"?: string;
                    "from_user_id": string;
                    "group_id": string;
                    "id"?: string;
                    "method"?: string;
                    "note"?: string | null;
                    "status"?: string;
                    "to_user_id": string;
                    "updated_at"?: string;
                };
                Update: {
                    "amount_paise"?: number;
                    "client_request_id"?: string | null;
                    "confirmed_at"?: string | null;
                    "created_at"?: string;
                    "created_by"?: string;
                    "currency"?: string;
                    "from_user_id"?: string;
                    "group_id"?: string;
                    "id"?: string;
                    "method"?: string;
                    "note"?: string | null;
                    "status"?: string;
                    "to_user_id"?: string;
                    "updated_at"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "payments_created_by_fkey";
                        columns: [
                            "created_by"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "payments_from_user_id_fkey";
                        columns: [
                            "from_user_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "payments_group_id_fkey";
                        columns: [
                            "group_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "groups";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "payments_to_user_id_fkey";
                        columns: [
                            "to_user_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "profiles": {
                Row: {
                    "avatar_url": string | null;
                    "created_at": string;
                    "full_name": string;
                    "id": string;
                    "phone": string | null;
                    "updated_at": string;
                };
                ComputedFields: never;
                Insert: {
                    "avatar_url"?: string | null;
                    "created_at"?: string;
                    "full_name": string;
                    "id": string;
                    "phone"?: string | null;
                    "updated_at"?: string;
                };
                Update: {
                    "avatar_url"?: string | null;
                    "created_at"?: string;
                    "full_name"?: string;
                    "id"?: string;
                    "phone"?: string | null;
                    "updated_at"?: string;
                };
                Relationships: [
                ];
            };
        };
        Views: {
            [_ in never]: never;
        };
        Functions: {
            "accept_group_invite": {
                Args: {
                    "p_token": string;
                };
                Returns: string;
            };
            "can_manage_expense": {
                Args: {
                    "p_expense_id": string;
                    "p_user_id"?: string;
                };
                Returns: boolean;
            };
            "can_view_profile": {
                Args: {
                    "p_profile_id": string;
                };
                Returns: boolean;
            };
            "create_expense_multi": {
                Args: {
                    "p_amount_paise": number;
                    "p_client_request_id"?: string;
                    "p_description": string;
                    "p_group_id": string;
                    "p_notes"?: string;
                    "p_payers": Json;
                    "p_split_type": string;
                    "p_splits": Json;
                };
                Returns: string;
            };
            "create_group": {
                Args: {
                    "p_client_request_id"?: string;
                    "p_description"?: string;
                    "p_group_type"?: string;
                    "p_name": string;
                };
                Returns: string;
            };
            "create_group_invite": {
                Args: {
                    "p_expires_in_hours"?: number;
                    "p_group_id": string;
                };
                Returns: {
                    "expires_at": string;
                    "invite_id": string;
                    "token": string;
                }[];
            };
            "derive_group_balances": {
                Args: {
                    "p_group_id": string;
                };
                Returns: {
                    "balance_paise": number;
                    "user_id": string;
                }[];
            };
            "get_activity": {
                Args: {
                    "p_before_id"?: number;
                    "p_group_id"?: string;
                    "p_limit"?: number;
                };
                Returns: {
                    "actor_avatar_url": string;
                    "actor_id": string;
                    "actor_name": string;
                    "created_at": string;
                    "entity_id": string;
                    "event_type": string;
                    "group_id": string;
                    "group_name": string;
                    "id": number;
                    "metadata": Json;
                    "subject_id": string;
                    "subject_name": string;
                }[];
            };
            "get_group_balances": {
                Args: {
                    "p_group_id": string;
                };
                Returns: {
                    "balance_paise": number;
                    "user_id": string;
                }[];
            };
            "get_group_overviews": {
                Args: Record<PropertyKey, never>;
                Returns: {
                    "archived_at": string;
                    "balance_paise": number;
                    "created_at": string;
                    "description": string;
                    "group_id": string;
                    "group_type": string;
                    "last_activity_at": string;
                    "member_count": number;
                    "name": string;
                    "payments_to_confirm": number;
                    "role": string;
                }[];
            };
            "get_invite_preview": {
                Args: {
                    "p_token": string;
                };
                Returns: {
                    "expires_at": string;
                    "group_id": string;
                    "group_name": string;
                    "group_type": string;
                    "invited_by_name": string;
                    "is_member": boolean;
                    "member_count": number;
                }[];
            };
            "insert_expense_allocations": {
                Args: {
                    "p_expense_id": string;
                    "p_payers": Json;
                    "p_splits": Json;
                };
                Returns: undefined;
            };
            "is_active_group_member": {
                Args: {
                    "p_group_id": string;
                    "p_user_id"?: string;
                };
                Returns: boolean;
            };
            "is_group_admin": {
                Args: {
                    "p_group_id": string;
                    "p_user_id"?: string;
                };
                Returns: boolean;
            };
            "leave_group": {
                Args: {
                    "p_group_id": string;
                };
                Returns: undefined;
            };
            "lock_group": {
                Args: {
                    "p_allow_archived"?: boolean;
                    "p_exclusive"?: boolean;
                    "p_group_id": string;
                };
                Returns: undefined;
            };
            "lock_group_as_admin": {
                Args: {
                    "p_allow_archived"?: boolean;
                    "p_exclusive"?: boolean;
                    "p_group_id": string;
                };
                Returns: undefined;
            };
            "record_payment": {
                Args: {
                    "p_amount_paise": number;
                    "p_client_request_id": string;
                    "p_group_id": string;
                    "p_method"?: string;
                    "p_note"?: string;
                    "p_to_user_id": string;
                };
                Returns: {
                    "amount_paise": number;
                    "client_request_id": string | null;
                    "confirmed_at": string | null;
                    "created_at": string;
                    "created_by": string;
                    "currency": string;
                    "from_user_id": string;
                    "group_id": string;
                    "id": string;
                    "method": string;
                    "note": string | null;
                    "status": string;
                    "to_user_id": string;
                    "updated_at": string;
                };
                SetofOptions: {
                    from: "*";
                    to: "payments";
                    isOneToOne: true;
                    isSetofReturn: false;
                };
            };
            "remove_group_member": {
                Args: {
                    "p_group_id": string;
                    "p_user_id": string;
                };
                Returns: undefined;
            };
            "require_settled": {
                Args: {
                    "p_group_id": string;
                    "p_user_id"?: string;
                };
                Returns: undefined;
            };
            "require_usable_invite": {
                Args: {
                    "p_invite": Omit<Database["public"]["Tables"]["group_invites"]["Row"], Database["public"]["Tables"]["group_invites"]["ComputedFields"]>;
                };
                Returns: undefined;
            };
            "require_valid_expense": {
                Args: {
                    "p_amount_paise": number;
                    "p_description": string;
                    "p_notes": string;
                    "p_payers": Json;
                    "p_split_type": string;
                    "p_splits": Json;
                };
                Returns: undefined;
            };
            "require_valid_group": {
                Args: {
                    "p_description": string;
                    "p_group_type": string;
                    "p_name": string;
                };
                Returns: undefined;
            };
            "resolve_payment": {
                Args: {
                    "p_payment_id": string;
                    "p_status": string;
                };
                Returns: {
                    "amount_paise": number;
                    "client_request_id": string | null;
                    "confirmed_at": string | null;
                    "created_at": string;
                    "created_by": string;
                    "currency": string;
                    "from_user_id": string;
                    "group_id": string;
                    "id": string;
                    "method": string;
                    "note": string | null;
                    "status": string;
                    "to_user_id": string;
                    "updated_at": string;
                };
                SetofOptions: {
                    from: "*";
                    to: "payments";
                    isOneToOne: true;
                    isSetofReturn: false;
                };
            };
            "revoke_group_invite": {
                Args: {
                    "p_invite_id": string;
                };
                Returns: undefined;
            };
            "set_group_archived": {
                Args: {
                    "p_archived": boolean;
                    "p_group_id": string;
                };
                Returns: undefined;
            };
            "set_group_member_role": {
                Args: {
                    "p_group_id": string;
                    "p_role": string;
                    "p_user_id": string;
                };
                Returns: undefined;
            };
            "update_expense_multi": {
                Args: {
                    "p_amount_paise": number;
                    "p_description": string;
                    "p_expected_updated_at": string;
                    "p_expense_id": string;
                    "p_notes"?: string;
                    "p_payers": Json;
                    "p_split_type": string;
                    "p_splits": Json;
                };
                Returns: undefined;
            };
            "update_group": {
                Args: {
                    "p_description": string;
                    "p_group_id": string;
                    "p_group_type": string;
                    "p_name": string;
                };
                Returns: undefined;
            };
            "void_expense": {
                Args: {
                    "p_expense_id": string;
                };
                Returns: undefined;
            };
        };
        Enums: {
            [_ in never]: never;
        };
        CompositeTypes: {
            [_ in never]: never;
        };
    };
};
type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;
type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];
export type Tables<DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"]) | {
    schema: keyof DatabaseWithoutInternals;
}, TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] & DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"]) : never = never> = DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] & DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
    Row: infer R;
} ? R : never : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"]) ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
    Row: infer R;
} ? R : never : never;
export type TablesInsert<DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] | {
    schema: keyof DatabaseWithoutInternals;
}, TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] : never = never> = DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
    Insert: infer I;
} ? I : never : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
    Insert: infer I;
} ? I : never : never;
export type TablesUpdate<DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] | {
    schema: keyof DatabaseWithoutInternals;
}, TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] : never = never> = DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
    Update: infer U;
} ? U : never : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
    Update: infer U;
} ? U : never : never;
export type Enums<DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"] | {
    schema: keyof DatabaseWithoutInternals;
}, EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"] : never = never> = DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName] : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"] ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions] : never;
export type CompositeTypes<PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"] | {
    schema: keyof DatabaseWithoutInternals;
}, CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"] : never = never> = PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName] : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"] ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions] : never;
export const Constants = {
    "public": {
        Enums: {}
    }
} as const;
