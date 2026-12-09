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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      abonnement_status: {
        Row: {
          couleur: string
          created_at: string | null
          dashboard_type: Database["public"]["Enums"]["dashboard_status_type"]
          email_body: string | null
          email_subject: string
          est_paye: boolean
          icon_auto_email: string
          icon_manual_email: string
          id: string
          libelle: string
          ordre: number
          post_email_status_id: string | null
          upgrade_send_email: boolean
          upgrade_target_status_id: string | null
        }
        ComputedFields: never
        Insert: {
          couleur: string
          created_at?: string | null
          dashboard_type?: Database["public"]["Enums"]["dashboard_status_type"]
          email_body?: string | null
          email_subject?: string
          est_paye?: boolean
          icon_auto_email?: string
          icon_manual_email?: string
          id?: string
          libelle: string
          ordre?: number
          post_email_status_id?: string | null
          upgrade_send_email?: boolean
          upgrade_target_status_id?: string | null
        }
        Update: {
          couleur?: string
          created_at?: string | null
          dashboard_type?: Database["public"]["Enums"]["dashboard_status_type"]
          email_body?: string | null
          email_subject?: string
          est_paye?: boolean
          icon_auto_email?: string
          icon_manual_email?: string
          id?: string
          libelle?: string
          ordre?: number
          post_email_status_id?: string | null
          upgrade_send_email?: boolean
          upgrade_target_status_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "abonnement_status_post_email_status_id_fkey"
            columns: ["post_email_status_id"]
            isOneToOne: false
            referencedRelation: "abonnement_status"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "abonnement_status_upgrade_target_status_id_fkey"
            columns: ["upgrade_target_status_id"]
            isOneToOne: false
            referencedRelation: "abonnement_status"
            referencedColumns: ["id"]
          },
        ]
      }
      abonnements: {
        Row: {
          client_id: string | null
          contact_mood: string | null
          created_at: string | null
          date_deliver: string | null
          id: string
          intervention_id: string | null
          is_aligned: boolean
          is_gift: boolean | null
          is_phone: boolean
          is_reserved: boolean | null
          is_trsh: boolean
          last_lock_id: string | null
          last_status_change_at: string | null
          last_status_change_source: string
          nom_abonnement: string | null
          note: string | null
          pack_id: string
          prix_client: number
          remise: number
          slot_index: number | null
          status_hors_paiement: string | null
          status_id: string
          tech_action_id: string | null
          tech_revenu_id: string | null
          type_facturation: string | null
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          contact_mood?: string | null
          created_at?: string | null
          date_deliver?: string | null
          id?: string
          intervention_id?: string | null
          is_aligned?: boolean
          is_gift?: boolean | null
          is_phone?: boolean
          is_reserved?: boolean | null
          is_trsh?: boolean
          last_lock_id?: string | null
          last_status_change_at?: string | null
          last_status_change_source?: string
          nom_abonnement?: string | null
          note?: string | null
          pack_id: string
          prix_client: number
          remise?: number
          slot_index?: number | null
          status_hors_paiement?: string | null
          status_id: string
          tech_action_id?: string | null
          tech_revenu_id?: string | null
          type_facturation?: string | null
        }
        Update: {
          client_id?: string | null
          contact_mood?: string | null
          created_at?: string | null
          date_deliver?: string | null
          id?: string
          intervention_id?: string | null
          is_aligned?: boolean
          is_gift?: boolean | null
          is_phone?: boolean
          is_reserved?: boolean | null
          is_trsh?: boolean
          last_lock_id?: string | null
          last_status_change_at?: string | null
          last_status_change_source?: string
          nom_abonnement?: string | null
          note?: string | null
          pack_id?: string
          prix_client?: number
          remise?: number
          slot_index?: number | null
          status_hors_paiement?: string | null
          status_id?: string
          tech_action_id?: string | null
          tech_revenu_id?: string | null
          type_facturation?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "abonnements_intervention_id_fkey"
            columns: ["intervention_id"]
            isOneToOne: false
            referencedRelation: "interventions_sur_site"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "abonnements_last_lock_id_fkey"
            columns: ["last_lock_id"]
            isOneToOne: false
            referencedRelation: "entity_locks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "abonnements_status_hors_paiement_fkey"
            columns: ["status_hors_paiement"]
            isOneToOne: false
            referencedRelation: "abonnement_status"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "abonnements_tech_action_id_fkey"
            columns: ["tech_action_id"]
            isOneToOne: false
            referencedRelation: "techniciens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "abonnements_tech_revenu_id_fkey"
            columns: ["tech_revenu_id"]
            isOneToOne: false
            referencedRelation: "techniciens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_abonnements_client_id"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_abonnements_pack_id"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "packs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_abonnements_status_id"
            columns: ["status_id"]
            isOneToOne: false
            referencedRelation: "abonnement_status"
            referencedColumns: ["id"]
          },
        ]
      }
      abonnements_vente_intervention: {
        Row: {
          abonnement_vente_type_id: string | null
          created_at: string
          date_debut: string
          date_fin: string
          description: string | null
          frequence: string
          id: string
          intervention_sur_site_id: string
          is_aligned: boolean
          is_offert: boolean
          nom_abonnement: string
          prix_achat: number | null
          prix_unitaire: number
          quantite: number
          remise: number | null
        }
        ComputedFields: never
        Insert: {
          abonnement_vente_type_id?: string | null
          created_at?: string
          date_debut?: string
          date_fin?: string
          description?: string | null
          frequence?: string
          id?: string
          intervention_sur_site_id: string
          is_aligned?: boolean
          is_offert?: boolean
          nom_abonnement: string
          prix_achat?: number | null
          prix_unitaire?: number
          quantite?: number
          remise?: number | null
        }
        Update: {
          abonnement_vente_type_id?: string | null
          created_at?: string
          date_debut?: string
          date_fin?: string
          description?: string | null
          frequence?: string
          id?: string
          intervention_sur_site_id?: string
          is_aligned?: boolean
          is_offert?: boolean
          nom_abonnement?: string
          prix_achat?: number | null
          prix_unitaire?: number
          quantite?: number
          remise?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "abonnements_vente_intervention_abonnement_vente_type_id_fkey"
            columns: ["abonnement_vente_type_id"]
            isOneToOne: false
            referencedRelation: "abonnements_vente_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "abonnements_vente_intervention_intervention_sur_site_id_fkey"
            columns: ["intervention_sur_site_id"]
            isOneToOne: false
            referencedRelation: "interventions_sur_site"
            referencedColumns: ["id"]
          },
        ]
      }
      abonnements_vente_types: {
        Row: {
          catalogue_group_id: string | null
          created_at: string
          description: string | null
          frequence: string
          id: string
          is_archived: boolean
          nom: string
          prix_achat_ht: number
          prix_vente_ht: number
        }
        ComputedFields: never
        Insert: {
          catalogue_group_id?: string | null
          created_at?: string
          description?: string | null
          frequence?: string
          id?: string
          is_archived?: boolean
          nom: string
          prix_achat_ht?: number
          prix_vente_ht?: number
        }
        Update: {
          catalogue_group_id?: string | null
          created_at?: string
          description?: string | null
          frequence?: string
          id?: string
          is_archived?: boolean
          nom?: string
          prix_achat_ht?: number
          prix_vente_ht?: number
        }
        Relationships: [
          {
            foreignKeyName: "abonnements_vente_types_catalogue_group_id_fkey"
            columns: ["catalogue_group_id"]
            isOneToOne: false
            referencedRelation: "catalogue_groupes"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      catalogue_groupes: {
        Row: {
          color: string | null
          created_at: string | null
          description: string | null
          id: string
          is_default: boolean | null
          nom: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          is_default?: boolean | null
          nom: string
        }
        Update: {
          color?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          is_default?: boolean | null
          nom?: string
        }
        Relationships: []
      }
      catalogue_taches: {
        Row: {
          catalogue_item_id: string
          catalogue_type: string
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          lien: string | null
          nom: string
          ordre: number
          parent_id: string | null
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          catalogue_item_id: string
          catalogue_type: string
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          lien?: string | null
          nom: string
          ordre?: number
          parent_id?: string | null
          video_url?: string | null
        }
        Update: {
          catalogue_item_id?: string
          catalogue_type?: string
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          lien?: string | null
          nom?: string
          ordre?: number
          parent_id?: string | null
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "catalogue_taches_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "catalogue_taches"
            referencedColumns: ["id"]
          },
        ]
      }
      client_groups: {
        Row: {
          couleur: string
          created_at: string | null
          id: string
          is_archived: boolean | null
          nom: string
        }
        ComputedFields: never
        Insert: {
          couleur?: string
          created_at?: string | null
          id?: string
          is_archived?: boolean | null
          nom: string
        }
        Update: {
          couleur?: string
          created_at?: string | null
          id?: string
          is_archived?: boolean | null
          nom?: string
        }
        Relationships: []
      }
      clients: {
        Row: {
          adresse: string | null
          ajoute_par: string | null
          ca_total: number | null
          catalogue_group_id: string | null
          code_postal: string | null
          contact_mood: string | null
          created_at: string | null
          date_acquisition: string | null
          date_anniversaire: string | null
          duree_moyenne_intervention: number | null
          email: string | null
          en_lien_avec: NonNullable<Json>
          group_id: string | null
          groupe: string | null
          id: string
          is_archived: boolean | null
          last_lock_id: string | null
          memo_pass: string | null
          nom: string | null
          nombre_interventions: number | null
          note: string | null
          numero_tva: string | null
          pass: string | null
          pays: string | null
          point_de_vente_id: string | null
          prenom: string | null
          siren: string | null
          siret: string | null
          societe: string | null
          solde_restant_minutes: number | null
          total_minutes_achetees: number | null
          total_minutes_consommees: number | null
          ville: string | null
        }
        ComputedFields: never
        Insert: {
          adresse?: string | null
          ajoute_par?: string | null
          ca_total?: number | null
          catalogue_group_id?: string | null
          code_postal?: string | null
          contact_mood?: string | null
          created_at?: string | null
          date_acquisition?: string | null
          date_anniversaire?: string | null
          duree_moyenne_intervention?: number | null
          email?: string | null
          en_lien_avec?: NonNullable<Json>
          group_id?: string | null
          groupe?: string | null
          id?: string
          is_archived?: boolean | null
          last_lock_id?: string | null
          memo_pass?: string | null
          nom?: string | null
          nombre_interventions?: number | null
          note?: string | null
          numero_tva?: string | null
          pass?: string | null
          pays?: string | null
          point_de_vente_id?: string | null
          prenom?: string | null
          siren?: string | null
          siret?: string | null
          societe?: string | null
          solde_restant_minutes?: number | null
          total_minutes_achetees?: number | null
          total_minutes_consommees?: number | null
          ville?: string | null
        }
        Update: {
          adresse?: string | null
          ajoute_par?: string | null
          ca_total?: number | null
          catalogue_group_id?: string | null
          code_postal?: string | null
          contact_mood?: string | null
          created_at?: string | null
          date_acquisition?: string | null
          date_anniversaire?: string | null
          duree_moyenne_intervention?: number | null
          email?: string | null
          en_lien_avec?: NonNullable<Json>
          group_id?: string | null
          groupe?: string | null
          id?: string
          is_archived?: boolean | null
          last_lock_id?: string | null
          memo_pass?: string | null
          nom?: string | null
          nombre_interventions?: number | null
          note?: string | null
          numero_tva?: string | null
          pass?: string | null
          pays?: string | null
          point_de_vente_id?: string | null
          prenom?: string | null
          siren?: string | null
          siret?: string | null
          societe?: string | null
          solde_restant_minutes?: number | null
          total_minutes_achetees?: number | null
          total_minutes_consommees?: number | null
          ville?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clients_catalogue_group_id_fkey"
            columns: ["catalogue_group_id"]
            isOneToOne: false
            referencedRelation: "catalogue_groupes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_last_lock_id_fkey"
            columns: ["last_lock_id"]
            isOneToOne: false
            referencedRelation: "entity_locks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_point_de_vente_id_fkey"
            columns: ["point_de_vente_id"]
            isOneToOne: false
            referencedRelation: "points_de_vente"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_clients_ajoute_par"
            columns: ["ajoute_par"]
            isOneToOne: false
            referencedRelation: "techniciens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_clients_group_id"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "client_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      comptes_client: {
        Row: {
          client_id: string
          created_at: string | null
          email: string
          id: string
          nom_boite: string | null
          password: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string | null
          email: string
          id?: string
          nom_boite?: string | null
          password?: string | null
          type: string
        }
        Update: {
          client_id?: string
          created_at?: string | null
          email?: string
          id?: string
          nom_boite?: string | null
          password?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "comptes_client_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      dashboard_fixed_data: {
        Row: {
          created_at: string | null
          id: string
          ik: number | null
          ik_n1: number | null
          ratio_sectoriel: number | null
          stock: number | null
          stock_n1: number | null
          updated_at: string | null
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          ik?: number | null
          ik_n1?: number | null
          ratio_sectoriel?: number | null
          stock?: number | null
          stock_n1?: number | null
          updated_at?: string | null
          year: number
        }
        Update: {
          created_at?: string | null
          id?: string
          ik?: number | null
          ik_n1?: number | null
          ratio_sectoriel?: number | null
          stock?: number | null
          stock_n1?: number | null
          updated_at?: string | null
          year?: number
        }
        Relationships: []
      }
      dashboard_technicien_stats: {
        Row: {
          bdf_abonnement_generated: number | null
          bdf_abonnement_generated_trsh: number | null
          bdf_abonnement_revenue: number | null
          bdf_abonnement_revenue_trsh: number | null
          ca_sur_site_beneficiaire: number | null
          ca_sur_site_vendeur: number | null
          created_at: string | null
          date_stat: string
          id: string
          interventions_sur_site_count: number | null
          magic_ca_jour: number | null
          magic_ca_normal_jour: number | null
          magic_ca_trsh_jour: number | null
          magic_interventions_jour: number | null
          magic_minutes_jour: number | null
          magic_revenu_tech_jour: number | null
          magic_revenu_tech_normal_jour: number | null
          magic_revenu_tech_trsh_jour: number | null
          magic_tickets_jour: number | null
          tech_id: string
        }
        ComputedFields: never
        Insert: {
          bdf_abonnement_generated?: number | null
          bdf_abonnement_generated_trsh?: number | null
          bdf_abonnement_revenue?: number | null
          bdf_abonnement_revenue_trsh?: number | null
          ca_sur_site_beneficiaire?: number | null
          ca_sur_site_vendeur?: number | null
          created_at?: string | null
          date_stat: string
          id?: string
          interventions_sur_site_count?: number | null
          magic_ca_jour?: number | null
          magic_ca_normal_jour?: number | null
          magic_ca_trsh_jour?: number | null
          magic_interventions_jour?: number | null
          magic_minutes_jour?: number | null
          magic_revenu_tech_jour?: number | null
          magic_revenu_tech_normal_jour?: number | null
          magic_revenu_tech_trsh_jour?: number | null
          magic_tickets_jour?: number | null
          tech_id: string
        }
        Update: {
          bdf_abonnement_generated?: number | null
          bdf_abonnement_generated_trsh?: number | null
          bdf_abonnement_revenue?: number | null
          bdf_abonnement_revenue_trsh?: number | null
          ca_sur_site_beneficiaire?: number | null
          ca_sur_site_vendeur?: number | null
          created_at?: string | null
          date_stat?: string
          id?: string
          interventions_sur_site_count?: number | null
          magic_ca_jour?: number | null
          magic_ca_normal_jour?: number | null
          magic_ca_trsh_jour?: number | null
          magic_interventions_jour?: number | null
          magic_minutes_jour?: number | null
          magic_revenu_tech_jour?: number | null
          magic_revenu_tech_normal_jour?: number | null
          magic_revenu_tech_trsh_jour?: number | null
          magic_tickets_jour?: number | null
          tech_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_dashboard_technicien_stats_tech_id"
            columns: ["tech_id"]
            isOneToOne: false
            referencedRelation: "techniciens"
            referencedColumns: ["id"]
          },
        ]
      }
      dashboard_widgets: {
        Row: {
          accent_color: string | null
          config: Json | null
          created_at: string | null
          id: string
          is_builtin: boolean | null
          is_visible: boolean | null
          key: string
          position: number
          title: string
          updated_at: string | null
          widget_type: string
        }
        ComputedFields: never
        Insert: {
          accent_color?: string | null
          config?: Json | null
          created_at?: string | null
          id?: string
          is_builtin?: boolean | null
          is_visible?: boolean | null
          key: string
          position?: number
          title: string
          updated_at?: string | null
          widget_type: string
        }
        Update: {
          accent_color?: string | null
          config?: Json | null
          created_at?: string | null
          id?: string
          is_builtin?: boolean | null
          is_visible?: boolean | null
          key?: string
          position?: number
          title?: string
          updated_at?: string | null
          widget_type?: string
        }
        Relationships: []
      }
      depenses_fixes: {
        Row: {
          commentaire: string | null
          created_at: string
          date_debut: string
          date_fin: string | null
          id: string
          is_active: boolean
          is_masse_salariale: boolean
          is_taxe_impot: boolean
          montant_ht: number
          montant_ttc: number
          montant_tva: number
          recurrence_day: number | null
          recurrence_interval: number
          recurrence_type: string
          titre: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          commentaire?: string | null
          created_at?: string
          date_debut: string
          date_fin?: string | null
          id?: string
          is_active?: boolean
          is_masse_salariale?: boolean
          is_taxe_impot?: boolean
          montant_ht?: number
          montant_ttc?: number
          montant_tva?: number
          recurrence_day?: number | null
          recurrence_interval?: number
          recurrence_type: string
          titre: string
          updated_at?: string
        }
        Update: {
          commentaire?: string | null
          created_at?: string
          date_debut?: string
          date_fin?: string | null
          id?: string
          is_active?: boolean
          is_masse_salariale?: boolean
          is_taxe_impot?: boolean
          montant_ht?: number
          montant_ttc?: number
          montant_tva?: number
          recurrence_day?: number | null
          recurrence_interval?: number
          recurrence_type?: string
          titre?: string
          updated_at?: string
        }
        Relationships: []
      }
      email_logs: {
        Row: {
          body: string
          client_id: string | null
          created_at: string
          id: string
          metadata: Json | null
          open_count: number
          opened_at: string | null
          pack_id: string | null
          recipient: string
          sent_at: string
          status: string
          subject: string
          upgrade_link_click_count: number
          upgrade_link_used_at: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          client_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json | null
          open_count?: number
          opened_at?: string | null
          pack_id?: string | null
          recipient: string
          sent_at?: string
          status?: string
          subject: string
          upgrade_link_click_count?: number
          upgrade_link_used_at?: string | null
        }
        Update: {
          body?: string
          client_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json | null
          open_count?: number
          opened_at?: string | null
          pack_id?: string | null
          recipient?: string
          sent_at?: string
          status?: string
          subject?: string
          upgrade_link_click_count?: number
          upgrade_link_used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_logs_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_logs_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "packs"
            referencedColumns: ["id"]
          },
        ]
      }
      entity_locks: {
        Row: {
          created_at: string
          entity_id: string
          entity_type: string
          heartbeat_at: string | null
          id: string
          last_activity_at: string
          technicien_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entity_id: string
          entity_type: string
          heartbeat_at?: string | null
          id?: string
          last_activity_at?: string
          technicien_id?: string | null
        }
        Update: {
          created_at?: string
          entity_id?: string
          entity_type?: string
          heartbeat_at?: string | null
          id?: string
          last_activity_at?: string
          technicien_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_entity_locks_technicien"
            columns: ["technicien_id"]
            isOneToOne: false
            referencedRelation: "techniciens"
            referencedColumns: ["id"]
          },
        ]
      }
      entity_locks_logs: {
        Row: {
          action: string
          app_name: string
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          reason: string
          technicien_email: string | null
          technicien_id: string | null
        }
        ComputedFields: never
        Insert: {
          action?: string
          app_name: string
          created_at?: string
          entity_id: string
          entity_type: string
          id?: string
          reason: string
          technicien_email?: string | null
          technicien_id?: string | null
        }
        Update: {
          action?: string
          app_name?: string
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: string
          reason?: string
          technicien_email?: string | null
          technicien_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "entity_locks_logs_technicien_id_fkey"
            columns: ["technicien_id"]
            isOneToOne: false
            referencedRelation: "techniciens"
            referencedColumns: ["id"]
          },
        ]
      }
      equipements: {
        Row: {
          client_id: string | null
          created_at: string
          date_equipement: string
          etat: string
          id: string
          nom: string
          notes: string | null
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string
          date_equipement?: string
          etat?: string
          id?: string
          nom: string
          notes?: string | null
          type: string
          updated_at?: string
        }
        Update: {
          client_id?: string | null
          created_at?: string
          date_equipement?: string
          etat?: string
          id?: string
          nom?: string
          notes?: string | null
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipements_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      factures_achats: {
        Row: {
          commentaire: string | null
          created_at: string
          date: string
          fournisseur_id: string | null
          id: string
          identifiant: string | null
          num_facture: string
          total_ht: number
          total_ttc: number
          total_tva: number
        }
        ComputedFields: never
        Insert: {
          commentaire?: string | null
          created_at?: string
          date?: string
          fournisseur_id?: string | null
          id?: string
          identifiant?: string | null
          num_facture: string
          total_ht?: number
          total_ttc?: number
          total_tva?: number
        }
        Update: {
          commentaire?: string | null
          created_at?: string
          date?: string
          fournisseur_id?: string | null
          id?: string
          identifiant?: string | null
          num_facture?: string
          total_ht?: number
          total_ttc?: number
          total_tva?: number
        }
        Relationships: [
          {
            foreignKeyName: "factures_achats_fournisseur_id_fkey"
            columns: ["fournisseur_id"]
            isOneToOne: false
            referencedRelation: "fournisseurs"
            referencedColumns: ["id"]
          },
        ]
      }
      fiche_pc: {
        Row: {
          created_at: string
          emc: string | null
          id: string
          identifiant: string | null
          model: string | null
          modele: string | null
          mot_de_passe: string | null
          num_serie: string | null
          reference: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emc?: string | null
          id?: string
          identifiant?: string | null
          model?: string | null
          modele?: string | null
          mot_de_passe?: string | null
          num_serie?: string | null
          reference?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          emc?: string | null
          id?: string
          identifiant?: string | null
          model?: string | null
          modele?: string | null
          mot_de_passe?: string | null
          num_serie?: string | null
          reference?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      fournisseurs: {
        Row: {
          created_at: string
          email: string | null
          id: string
          nom: string
          phone: string | null
          siren: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          nom: string
          phone?: string | null
          siren?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          nom?: string
          phone?: string | null
          siren?: string | null
        }
        Relationships: []
      }
      inter_presta: {
        Row: {
          cout_prestation: number
          created_at: string
          date_depot_presta: string | null
          date_derniere_modif: string | null
          date_recup_estimee: string | null
          date_recup_presta: string | null
          derniere_modif_by: string | null
          devis: string | null
          id: string
          intervention_id: string | null
          intervention_sur_site_id: string | null
          is_offert: boolean | null
          last_seen_by_other: string | null
          motif: string | null
          prestataire_id: string
          prix_vente: number | null
          remise: number | null
          session: boolean | null
          status: string | null
          titre_intervention: string | null
        }
        ComputedFields: never
        Insert: {
          cout_prestation?: number
          created_at?: string
          date_depot_presta?: string | null
          date_derniere_modif?: string | null
          date_recup_estimee?: string | null
          date_recup_presta?: string | null
          derniere_modif_by?: string | null
          devis?: string | null
          id?: string
          intervention_id?: string | null
          intervention_sur_site_id?: string | null
          is_offert?: boolean | null
          last_seen_by_other?: string | null
          motif?: string | null
          prestataire_id: string
          prix_vente?: number | null
          remise?: number | null
          session?: boolean | null
          status?: string | null
          titre_intervention?: string | null
        }
        Update: {
          cout_prestation?: number
          created_at?: string
          date_depot_presta?: string | null
          date_derniere_modif?: string | null
          date_recup_estimee?: string | null
          date_recup_presta?: string | null
          derniere_modif_by?: string | null
          devis?: string | null
          id?: string
          intervention_id?: string | null
          intervention_sur_site_id?: string | null
          is_offert?: boolean | null
          last_seen_by_other?: string | null
          motif?: string | null
          prestataire_id?: string
          prix_vente?: number | null
          remise?: number | null
          session?: boolean | null
          status?: string | null
          titre_intervention?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inter_presta_intervention_id_fkey_napali"
            columns: ["intervention_id"]
            isOneToOne: false
            referencedRelation: "interventions_napali"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inter_presta_intervention_sur_site_id_fkey"
            columns: ["intervention_sur_site_id"]
            isOneToOne: false
            referencedRelation: "interventions_sur_site"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inter_presta_prestataire_id_fkey"
            columns: ["prestataire_id"]
            isOneToOne: false
            referencedRelation: "prestataire"
            referencedColumns: ["id"]
          },
        ]
      }
      intervention_presets: {
        Row: {
          created_at: string | null
          description: string | null
          duree_minutes: number
          id: string
          is_archived: boolean | null
          nom: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          duree_minutes: number
          id?: string
          is_archived?: boolean | null
          nom: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          duree_minutes?: number
          id?: string
          is_archived?: boolean | null
          nom?: string
        }
        Relationships: []
      }
      intervention_taches: {
        Row: {
          abonnement_vente_ligne_id: string | null
          catalogue_item_id: string | null
          catalogue_type: string | null
          completed_at: string | null
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          intervention_id: string
          is_completed: boolean
          lien: string | null
          nom: string
          ordre: number
          parent_id: string | null
          prestation_ligne_id: string | null
          produit_ligne_id: string | null
          source_line_id: string | null
          technicien_id: string | null
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          abonnement_vente_ligne_id?: string | null
          catalogue_item_id?: string | null
          catalogue_type?: string | null
          completed_at?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          intervention_id: string
          is_completed?: boolean
          lien?: string | null
          nom: string
          ordre?: number
          parent_id?: string | null
          prestation_ligne_id?: string | null
          produit_ligne_id?: string | null
          source_line_id?: string | null
          technicien_id?: string | null
          video_url?: string | null
        }
        Update: {
          abonnement_vente_ligne_id?: string | null
          catalogue_item_id?: string | null
          catalogue_type?: string | null
          completed_at?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          intervention_id?: string
          is_completed?: boolean
          lien?: string | null
          nom?: string
          ordre?: number
          parent_id?: string | null
          prestation_ligne_id?: string | null
          produit_ligne_id?: string | null
          source_line_id?: string | null
          technicien_id?: string | null
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "intervention_taches_intervention_id_fkey"
            columns: ["intervention_id"]
            isOneToOne: false
            referencedRelation: "interventions_sur_site"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intervention_taches_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "intervention_taches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intervention_taches_prestation_ligne_id_fkey"
            columns: ["prestation_ligne_id"]
            isOneToOne: false
            referencedRelation: "interventions_lignes_sur_site"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intervention_taches_produit_ligne_id_fkey"
            columns: ["produit_ligne_id"]
            isOneToOne: false
            referencedRelation: "produits_intervention"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intervention_taches_technicien_id_fkey"
            columns: ["technicien_id"]
            isOneToOne: false
            referencedRelation: "techniciens"
            referencedColumns: ["id"]
          },
        ]
      }
      intervention_ticket_usage: {
        Row: {
          created_at: string | null
          id: string
          intervention_id: string
          minutes_utilisees: number
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          intervention_id: string
          minutes_utilisees: number
          ticket_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          intervention_id?: string
          minutes_utilisees?: number
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_intervention_ticket_usage_intervention_id"
            columns: ["intervention_id"]
            isOneToOne: false
            referencedRelation: "magic_interventions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_intervention_ticket_usage_ticket_id"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "magic_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      interventions_lignes_sur_site: {
        Row: {
          created_at: string
          description: string | null
          duree_minutes: number | null
          id: string
          inter_type_id: string | null
          intervention_id: string
          is_aligned: boolean
          is_hourly: boolean | null
          is_offert: boolean
          is_temp: boolean | null
          nom_prestation: string
          prix_ht: number
          quantite: number
          remise: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          duree_minutes?: number | null
          id?: string
          inter_type_id?: string | null
          intervention_id: string
          is_aligned?: boolean
          is_hourly?: boolean | null
          is_offert?: boolean
          is_temp?: boolean | null
          nom_prestation: string
          prix_ht?: number
          quantite?: number
          remise?: number
        }
        Update: {
          created_at?: string
          description?: string | null
          duree_minutes?: number | null
          id?: string
          inter_type_id?: string | null
          intervention_id?: string
          is_aligned?: boolean
          is_hourly?: boolean | null
          is_offert?: boolean
          is_temp?: boolean | null
          nom_prestation?: string
          prix_ht?: number
          quantite?: number
          remise?: number
        }
        Relationships: [
          {
            foreignKeyName: "interventions_lignes_sur_site_inter_type_id_fkey"
            columns: ["inter_type_id"]
            isOneToOne: false
            referencedRelation: "interventions_types_sur_site"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interventions_lignes_sur_site_intervention_id_fkey"
            columns: ["intervention_id"]
            isOneToOne: false
            referencedRelation: "interventions_sur_site"
            referencedColumns: ["id"]
          },
        ]
      }
      interventions_materiels: {
        Row: {
          created_at: string | null
          id: string
          intervention_id: string
          materiel_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          intervention_id: string
          materiel_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          intervention_id?: string
          materiel_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "interventions_materiels_intervention_id_fkey"
            columns: ["intervention_id"]
            isOneToOne: false
            referencedRelation: "interventions_sur_site"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interventions_materiels_materiel_id_fkey"
            columns: ["materiel_id"]
            isOneToOne: false
            referencedRelation: "materiels"
            referencedColumns: ["id"]
          },
        ]
      }
      interventions_napali: {
        Row: {
          avec_chargeur: boolean
          cout_materiel: number
          created_at: string
          date_depot: string | null
          date_recup: string | null
          date_virement: string | null
          devis_envoye: boolean
          devis_num: string | null
          etat: Database["public"]["Enums"]["intervention_etat"] | null
          facture_num: string | null
          fiche_pc_id: string
          ht: number
          id: string
          marge_ht: number
          motif: string | null
          numero_virement: string | null
          signataire_depot: string | null
          signataire_retrait: string | null
          signature: string | null
          signature_depot: string | null
          signature_retrait: string | null
          status: Database["public"]["Enums"]["intervention_status"]
          ttc: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avec_chargeur?: boolean
          cout_materiel?: number
          created_at?: string
          date_depot?: string | null
          date_recup?: string | null
          date_virement?: string | null
          devis_envoye?: boolean
          devis_num?: string | null
          etat?: Database["public"]["Enums"]["intervention_etat"] | null
          facture_num?: string | null
          fiche_pc_id: string
          ht?: number
          id?: string
          marge_ht?: number
          motif?: string | null
          numero_virement?: string | null
          signataire_depot?: string | null
          signataire_retrait?: string | null
          signature?: string | null
          signature_depot?: string | null
          signature_retrait?: string | null
          status?: Database["public"]["Enums"]["intervention_status"]
          ttc?: number
          updated_at?: string
        }
        Update: {
          avec_chargeur?: boolean
          cout_materiel?: number
          created_at?: string
          date_depot?: string | null
          date_recup?: string | null
          date_virement?: string | null
          devis_envoye?: boolean
          devis_num?: string | null
          etat?: Database["public"]["Enums"]["intervention_etat"] | null
          facture_num?: string | null
          fiche_pc_id?: string
          ht?: number
          id?: string
          marge_ht?: number
          motif?: string | null
          numero_virement?: string | null
          signataire_depot?: string | null
          signataire_retrait?: string | null
          signature?: string | null
          signature_depot?: string | null
          signature_retrait?: string | null
          status?: Database["public"]["Enums"]["intervention_status"]
          ttc?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "intervention_fiche_pc_id_fkey"
            columns: ["fiche_pc_id"]
            isOneToOne: false
            referencedRelation: "fiche_pc"
            referencedColumns: ["id"]
          },
        ]
      }
      interventions_sur_site: {
        Row: {
          beneficiaire_id: string | null
          ca_antivirus_ht: number
          ca_prestations_ht: number
          ca_produits_ht: number
          ca_tickets_ht: number
          ca_vente_abonnements_ht: number
          charges_abonnements_ht: number
          charges_materiel_ht: number
          charges_prestations_ht: number
          chargeur: boolean | null
          client_id: string | null
          created_at: string
          date_depot: string | null
          date_du_bon: string | null
          date_effective: string | null
          date_retour_estimee: string | null
          date_retrait: string | null
          devis_envoye: boolean | null
          diagnostic_inft: string | null
          id: string
          is_sans_tva: boolean | null
          is_termine: boolean
          is_trsh: boolean | null
          is_urgent: boolean | null
          last_lock_id: string | null
          notes: string | null
          numero_devis: string | null
          numero_facture: string | null
          prediagnostic_client: string | null
          recurring_group_id: string | null
          recurring_rule: string | null
          signataire_depot: string | null
          signataire_retrait: string | null
          signature_depot: string | null
          signature_retrait: string | null
          technicien_id: string | null
          total_ca_ht: number
          total_charges_ht: number
          total_marge_ht: number
          vendeur_id: string | null
        }
        ComputedFields: never
        Insert: {
          beneficiaire_id?: string | null
          ca_antivirus_ht?: number
          ca_prestations_ht?: number
          ca_produits_ht?: number
          ca_tickets_ht?: number
          ca_vente_abonnements_ht?: number
          charges_abonnements_ht?: number
          charges_materiel_ht?: number
          charges_prestations_ht?: number
          chargeur?: boolean | null
          client_id?: string | null
          created_at?: string
          date_depot?: string | null
          date_du_bon?: string | null
          date_effective?: never
          date_retour_estimee?: string | null
          date_retrait?: string | null
          devis_envoye?: boolean | null
          diagnostic_inft?: string | null
          id?: string
          is_sans_tva?: boolean | null
          is_termine?: boolean
          is_trsh?: boolean | null
          is_urgent?: boolean | null
          last_lock_id?: string | null
          notes?: string | null
          numero_devis?: string | null
          numero_facture?: string | null
          prediagnostic_client?: string | null
          recurring_group_id?: string | null
          recurring_rule?: string | null
          signataire_depot?: string | null
          signataire_retrait?: string | null
          signature_depot?: string | null
          signature_retrait?: string | null
          technicien_id?: string | null
          total_ca_ht?: number
          total_charges_ht?: number
          total_marge_ht?: number
          vendeur_id?: string | null
        }
        Update: {
          beneficiaire_id?: string | null
          ca_antivirus_ht?: number
          ca_prestations_ht?: number
          ca_produits_ht?: number
          ca_tickets_ht?: number
          ca_vente_abonnements_ht?: number
          charges_abonnements_ht?: number
          charges_materiel_ht?: number
          charges_prestations_ht?: number
          chargeur?: boolean | null
          client_id?: string | null
          created_at?: string
          date_depot?: string | null
          date_du_bon?: string | null
          date_effective?: never
          date_retour_estimee?: string | null
          date_retrait?: string | null
          devis_envoye?: boolean | null
          diagnostic_inft?: string | null
          id?: string
          is_sans_tva?: boolean | null
          is_termine?: boolean
          is_trsh?: boolean | null
          is_urgent?: boolean | null
          last_lock_id?: string | null
          notes?: string | null
          numero_devis?: string | null
          numero_facture?: string | null
          prediagnostic_client?: string | null
          recurring_group_id?: string | null
          recurring_rule?: string | null
          signataire_depot?: string | null
          signataire_retrait?: string | null
          signature_depot?: string | null
          signature_retrait?: string | null
          technicien_id?: string | null
          total_ca_ht?: number
          total_charges_ht?: number
          total_marge_ht?: number
          vendeur_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "interventions_sur_site_beneficiaire_id_fkey"
            columns: ["beneficiaire_id"]
            isOneToOne: false
            referencedRelation: "techniciens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interventions_sur_site_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interventions_sur_site_last_lock_id_fkey"
            columns: ["last_lock_id"]
            isOneToOne: false
            referencedRelation: "entity_locks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interventions_sur_site_technicien_id_fkey"
            columns: ["technicien_id"]
            isOneToOne: false
            referencedRelation: "techniciens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interventions_sur_site_vendeur_id_fkey"
            columns: ["vendeur_id"]
            isOneToOne: false
            referencedRelation: "techniciens"
            referencedColumns: ["id"]
          },
        ]
      }
      interventions_types_sur_site: {
        Row: {
          archived_at: string | null
          catalogue_group_id: string | null
          created_at: string
          description: string | null
          id: string
          is_archived: boolean | null
          is_hourly: boolean
          is_temp: boolean | null
          nom: string
          prix_ht: number
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          catalogue_group_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_archived?: boolean | null
          is_hourly?: boolean
          is_temp?: boolean | null
          nom: string
          prix_ht: number
        }
        Update: {
          archived_at?: string | null
          catalogue_group_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_archived?: boolean | null
          is_hourly?: boolean
          is_temp?: boolean | null
          nom?: string
          prix_ht?: number
        }
        Relationships: [
          {
            foreignKeyName: "interventions_types_sur_site_catalogue_group_id_fkey"
            columns: ["catalogue_group_id"]
            isOneToOne: false
            referencedRelation: "catalogue_groupes"
            referencedColumns: ["id"]
          },
        ]
      }
      magic_dashboard_client_stats: {
        Row: {
          ca_genere: number | null
          ca_normal: number | null
          ca_sur_site: number | null
          ca_trsh: number | null
          client_id: string
          date_stat: string
          id: string
          interventions_count: number | null
          interventions_sur_site_count: number | null
          minutes_achetees: number | null
          minutes_consommees: number | null
          minutes_restantes: number | null
          pending_total: number | null
          ticket_states: Json | null
        }
        ComputedFields: never
        Insert: {
          ca_genere?: number | null
          ca_normal?: number | null
          ca_sur_site?: number | null
          ca_trsh?: number | null
          client_id: string
          date_stat?: string
          id?: string
          interventions_count?: number | null
          interventions_sur_site_count?: number | null
          minutes_achetees?: number | null
          minutes_consommees?: number | null
          minutes_restantes?: number | null
          pending_total?: number | null
          ticket_states?: Json | null
        }
        Update: {
          ca_genere?: number | null
          ca_normal?: number | null
          ca_sur_site?: number | null
          ca_trsh?: number | null
          client_id?: string
          date_stat?: string
          id?: string
          interventions_count?: number | null
          interventions_sur_site_count?: number | null
          minutes_achetees?: number | null
          minutes_consommees?: number | null
          minutes_restantes?: number | null
          pending_total?: number | null
          ticket_states?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_dashboard_client_stats_client_id"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      magic_dashboard_entreprise_stats: {
        Row: {
          ca_normal: number | null
          ca_sur_site: number | null
          ca_total: number | null
          ca_trsh: number | null
          date_stat: string
          id: string
          interventions_count: number | null
          interventions_sur_site_count: number | null
          minutes_consommees: number | null
          minutes_restantes: number | null
          nb_clients_endettes: number | null
          nouveaux_clients: number | null
          nouveaux_materiels_count: number | null
          pending_total: number | null
          total_dette_minutes: number | null
        }
        ComputedFields: never
        Insert: {
          ca_normal?: number | null
          ca_sur_site?: number | null
          ca_total?: number | null
          ca_trsh?: number | null
          date_stat?: string
          id?: string
          interventions_count?: number | null
          interventions_sur_site_count?: number | null
          minutes_consommees?: number | null
          minutes_restantes?: number | null
          nb_clients_endettes?: number | null
          nouveaux_clients?: number | null
          nouveaux_materiels_count?: number | null
          pending_total?: number | null
          total_dette_minutes?: number | null
        }
        Update: {
          ca_normal?: number | null
          ca_sur_site?: number | null
          ca_total?: number | null
          ca_trsh?: number | null
          date_stat?: string
          id?: string
          interventions_count?: number | null
          interventions_sur_site_count?: number | null
          minutes_consommees?: number | null
          minutes_restantes?: number | null
          nb_clients_endettes?: number | null
          nouveaux_clients?: number | null
          nouveaux_materiels_count?: number | null
          pending_total?: number | null
          total_dette_minutes?: number | null
        }
        Relationships: []
      }
      magic_dashboard_group_stats: {
        Row: {
          ca_genere: number | null
          ca_total: number | null
          created_at: string | null
          date_stat: string
          group_id: string | null
          id: string
          interventions_count: number | null
          minutes_consommees: number | null
          nouveaux_clients: number | null
        }
        ComputedFields: never
        Insert: {
          ca_genere?: number | null
          ca_total?: number | null
          created_at?: string | null
          date_stat: string
          group_id?: string | null
          id?: string
          interventions_count?: number | null
          minutes_consommees?: number | null
          nouveaux_clients?: number | null
        }
        Update: {
          ca_genere?: number | null
          ca_total?: number | null
          created_at?: string | null
          date_stat?: string
          group_id?: string | null
          id?: string
          interventions_count?: number | null
          minutes_consommees?: number | null
          nouveaux_clients?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_dashboard_group_stats_group_id"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "client_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      magic_email_presets: {
        Row: {
          corps_html: string
          created_at: string | null
          id: string
          nom: string
          sujet: string
          type: string
        }
        ComputedFields: never
        Insert: {
          corps_html: string
          created_at?: string | null
          id?: string
          nom: string
          sujet: string
          type: string
        }
        Update: {
          corps_html?: string
          created_at?: string | null
          id?: string
          nom?: string
          sujet?: string
          type?: string
        }
        Relationships: []
      }
      magic_interventions: {
        Row: {
          client_id: string
          created_at: string | null
          date_inter: string | null
          description: string | null
          duree_minutes: number
          est_offerte: boolean
          id: string
          intervention_id: string | null
          last_lock_id: string | null
          preset_id: string | null
          revenu_ht: number | null
          tech_id: string
          titre: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string | null
          date_inter?: string | null
          description?: string | null
          duree_minutes: number
          est_offerte?: boolean
          id?: string
          intervention_id?: string | null
          last_lock_id?: string | null
          preset_id?: string | null
          revenu_ht?: number | null
          tech_id: string
          titre: string
        }
        Update: {
          client_id?: string
          created_at?: string | null
          date_inter?: string | null
          description?: string | null
          duree_minutes?: number
          est_offerte?: boolean
          id?: string
          intervention_id?: string | null
          last_lock_id?: string | null
          preset_id?: string | null
          revenu_ht?: number | null
          tech_id?: string
          titre?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_interventions_client_id"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_interventions_preset_id"
            columns: ["preset_id"]
            isOneToOne: false
            referencedRelation: "intervention_presets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_interventions_tech_id"
            columns: ["tech_id"]
            isOneToOne: false
            referencedRelation: "techniciens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "magic_interventions_intervention_id_fkey"
            columns: ["intervention_id"]
            isOneToOne: false
            referencedRelation: "interventions_sur_site"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "magic_interventions_last_lock_id_fkey"
            columns: ["last_lock_id"]
            isOneToOne: false
            referencedRelation: "entity_locks"
            referencedColumns: ["id"]
          },
        ]
      }
      magic_tickets: {
        Row: {
          client_id: string
          created_at: string | null
          date_achat: string | null
          date_expiration: string | null
          id: string
          intervention_id: string | null
          is_aligned: boolean
          is_offert: boolean
          is_paid: boolean | null
          is_trsh: boolean | null
          last_lock_id: string | null
          minutes_achetees: number
          minutes_restantes: number | null
          preset_id: string | null
          prix: number
          remise: number
          tech_id: string
          tech_revenu_id: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string | null
          date_achat?: string | null
          date_expiration?: string | null
          id?: string
          intervention_id?: string | null
          is_aligned?: boolean
          is_offert?: boolean
          is_paid?: boolean | null
          is_trsh?: boolean | null
          last_lock_id?: string | null
          minutes_achetees: number
          minutes_restantes?: number | null
          preset_id?: string | null
          prix: number
          remise?: number
          tech_id: string
          tech_revenu_id?: string | null
        }
        Update: {
          client_id?: string
          created_at?: string | null
          date_achat?: string | null
          date_expiration?: string | null
          id?: string
          intervention_id?: string | null
          is_aligned?: boolean
          is_offert?: boolean
          is_paid?: boolean | null
          is_trsh?: boolean | null
          last_lock_id?: string | null
          minutes_achetees?: number
          minutes_restantes?: number | null
          preset_id?: string | null
          prix?: number
          remise?: number
          tech_id?: string
          tech_revenu_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_tickets_client_id"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_tickets_preset_id"
            columns: ["preset_id"]
            isOneToOne: false
            referencedRelation: "ticket_presets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_tickets_tech_id"
            columns: ["tech_id"]
            isOneToOne: false
            referencedRelation: "techniciens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "magic_tickets_intervention_id_fkey"
            columns: ["intervention_id"]
            isOneToOne: false
            referencedRelation: "interventions_sur_site"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "magic_tickets_last_lock_id_fkey"
            columns: ["last_lock_id"]
            isOneToOne: false
            referencedRelation: "entity_locks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_tech_revenu_id_fkey"
            columns: ["tech_revenu_id"]
            isOneToOne: false
            referencedRelation: "techniciens"
            referencedColumns: ["id"]
          },
        ]
      }
      materiels: {
        Row: {
          annee: string | null
          authenticator: boolean
          client_id: string | null
          created_at: string
          emc: string | null
          id: string
          last_lock_id: string | null
          login_navigateur: string | null
          marque: string | null
          modele: string | null
          navigateur_utilise: string | null
          notes: string | null
          numero_serie: string | null
          pass_navigateur: string | null
          reference: string
          reference_apple: string | null
          taille_ecran: string | null
        }
        ComputedFields: never
        Insert: {
          annee?: string | null
          authenticator?: boolean
          client_id?: string | null
          created_at?: string
          emc?: string | null
          id?: string
          last_lock_id?: string | null
          login_navigateur?: string | null
          marque?: string | null
          modele?: string | null
          navigateur_utilise?: string | null
          notes?: string | null
          numero_serie?: string | null
          pass_navigateur?: string | null
          reference: string
          reference_apple?: string | null
          taille_ecran?: string | null
        }
        Update: {
          annee?: string | null
          authenticator?: boolean
          client_id?: string | null
          created_at?: string
          emc?: string | null
          id?: string
          last_lock_id?: string | null
          login_navigateur?: string | null
          marque?: string | null
          modele?: string | null
          navigateur_utilise?: string | null
          notes?: string | null
          numero_serie?: string | null
          pass_navigateur?: string | null
          reference?: string
          reference_apple?: string | null
          taille_ecran?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "materiels_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "materiels_last_lock_id_fkey"
            columns: ["last_lock_id"]
            isOneToOne: false
            referencedRelation: "entity_locks"
            referencedColumns: ["id"]
          },
        ]
      }
      napali_client_assigned: {
        Row: {
          client_id: string
          created_at: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "napali_client_assigned_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      offres: {
        Row: {
          created_at: string | null
          duree_mois: number
          est_archive: boolean | null
          id: string
          nb_acc: number
          nom: string
          prix_entreprise: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          duree_mois?: number
          est_archive?: boolean | null
          id?: string
          nb_acc: number
          nom: string
          prix_entreprise: number
        }
        Update: {
          created_at?: string | null
          duree_mois?: number
          est_archive?: boolean | null
          id?: string
          nb_acc?: number
          nom?: string
          prix_entreprise?: number
        }
        Relationships: []
      }
      pack_spacers: {
        Row: {
          created_at: string
          date_creation: string
          id: string
          span: number
          start_seq: number
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_creation: string
          id?: string
          span?: number
          start_seq: number
          year: number
        }
        Update: {
          created_at?: string
          date_creation?: string
          id?: string
          span?: number
          start_seq?: number
          year?: number
        }
        Relationships: []
      }
      packs: {
        Row: {
          created_at: string | null
          date_creation: string | null
          date_end: string
          id: string
          is_purchased: boolean | null
          nom: string
          offre_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          date_creation?: string | null
          date_end: string
          id?: string
          is_purchased?: boolean | null
          nom: string
          offre_id: string
        }
        Update: {
          created_at?: string | null
          date_creation?: string | null
          date_end?: string
          id?: string
          is_purchased?: boolean | null
          nom?: string
          offre_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_packs_offre_id"
            columns: ["offre_id"]
            isOneToOne: false
            referencedRelation: "offres"
            referencedColumns: ["id"]
          },
        ]
      }
      paiement_interventions: {
        Row: {
          compter_date_intervention: boolean
          created_at: string | null
          date_paiement: string
          id: string
          intervention_id: string
          montant_ht: number
          montant_ttc: number
          notes: string | null
          numero_facture: string | null
          statut: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          compter_date_intervention?: boolean
          created_at?: string | null
          date_paiement?: string
          id?: string
          intervention_id: string
          montant_ht?: number
          montant_ttc?: number
          notes?: string | null
          numero_facture?: string | null
          statut?: string | null
          updated_at?: string | null
        }
        Update: {
          compter_date_intervention?: boolean
          created_at?: string | null
          date_paiement?: string
          id?: string
          intervention_id?: string
          montant_ht?: number
          montant_ttc?: number
          notes?: string | null
          numero_facture?: string | null
          statut?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "paiement_interventions_intervention_id_fkey"
            columns: ["intervention_id"]
            isOneToOne: false
            referencedRelation: "interventions_sur_site"
            referencedColumns: ["id"]
          },
        ]
      }
      points_de_vente: {
        Row: {
          created_at: string | null
          id: string
          nom: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          nom: string
        }
        Update: {
          created_at?: string | null
          id?: string
          nom?: string
        }
        Relationships: []
      }
      prestataire: {
        Row: {
          created_at: string
          email: string | null
          id: string
          nom: string
          specialite: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          nom: string
          specialite?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          nom?: string
          specialite?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      prestation_type: {
        Row: {
          created_at: string
          id: string
          nom: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          nom: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          nom?: string
          updated_at?: string
        }
        Relationships: []
      }
      prestatype_inter_napali: {
        Row: {
          created_at: string
          intervention_id: string
          prestation_type_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          intervention_id: string
          prestation_type_id: string
        }
        Update: {
          created_at?: string
          intervention_id?: string
          prestation_type_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prestatype_inter_napali_intervention_id_fkey"
            columns: ["intervention_id"]
            isOneToOne: false
            referencedRelation: "interventions_napali"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prestatype_inter_napali_prestation_type_id_fkey"
            columns: ["prestation_type_id"]
            isOneToOne: false
            referencedRelation: "prestation_type"
            referencedColumns: ["id"]
          },
        ]
      }
      produits_intervention: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          intervention_sur_site_id: string | null
          is_aligned: boolean
          is_offert: boolean
          materiel_id: string | null
          nom_produit: string
          prix_achat: number | null
          prix_unitaire: number | null
          produit_type_id: string | null
          quantite: number | null
          remise: number | null
          type_transaction: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          intervention_sur_site_id?: string | null
          is_aligned?: boolean
          is_offert?: boolean
          materiel_id?: string | null
          nom_produit: string
          prix_achat?: number | null
          prix_unitaire?: number | null
          produit_type_id?: string | null
          quantite?: number | null
          remise?: number | null
          type_transaction: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          intervention_sur_site_id?: string | null
          is_aligned?: boolean
          is_offert?: boolean
          materiel_id?: string | null
          nom_produit?: string
          prix_achat?: number | null
          prix_unitaire?: number | null
          produit_type_id?: string | null
          quantite?: number | null
          remise?: number | null
          type_transaction?: string
        }
        Relationships: [
          {
            foreignKeyName: "produits_intervention_intervention_sur_site_id_fkey"
            columns: ["intervention_sur_site_id"]
            isOneToOne: false
            referencedRelation: "interventions_sur_site"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "produits_intervention_materiel_id_fkey"
            columns: ["materiel_id"]
            isOneToOne: false
            referencedRelation: "materiels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "produits_intervention_produit_type_id_fkey"
            columns: ["produit_type_id"]
            isOneToOne: false
            referencedRelation: "produits_types"
            referencedColumns: ["id"]
          },
        ]
      }
      produits_types: {
        Row: {
          archived_at: string | null
          catalogue_group_id: string | null
          created_at: string
          description: string | null
          id: string
          is_archived: boolean
          nom: string
          prix_achat_ht: number
          prix_vente_ht: number
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          catalogue_group_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_archived?: boolean
          nom: string
          prix_achat_ht?: number
          prix_vente_ht?: number
        }
        Update: {
          archived_at?: string | null
          catalogue_group_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_archived?: boolean
          nom?: string
          prix_achat_ht?: number
          prix_vente_ht?: number
        }
        Relationships: [
          {
            foreignKeyName: "produits_types_catalogue_group_id_fkey"
            columns: ["catalogue_group_id"]
            isOneToOne: false
            referencedRelation: "catalogue_groupes"
            referencedColumns: ["id"]
          },
        ]
      }
      roulette_etapes: {
        Row: {
          created_at: string | null
          description: string | null
          id: number
          nom: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          id: number
          nom: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: number
          nom?: string
        }
        Relationships: []
      }
      roulette_sessions_logs: {
        Row: {
          client_id: string | null
          created_at: string
          etape_id: number | null
          has_viewed_cgu: boolean
          id: string
          ip_address: string | null
          location: string | null
          metadata: Json | null
          montant_gagne: string | null
          platform: string | null
          session_id: string
          updated_at: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string
          etape_id?: number | null
          has_viewed_cgu?: boolean
          id?: string
          ip_address?: string | null
          location?: string | null
          metadata?: Json | null
          montant_gagne?: string | null
          platform?: string | null
          session_id: string
          updated_at?: string
          user_agent?: string | null
        }
        Update: {
          client_id?: string | null
          created_at?: string
          etape_id?: number | null
          has_viewed_cgu?: boolean
          id?: string
          ip_address?: string | null
          location?: string | null
          metadata?: Json | null
          montant_gagne?: string | null
          platform?: string | null
          session_id?: string
          updated_at?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "roulette_sessions_logs_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "roulette_sessions_logs_etape_id_fkey"
            columns: ["etape_id"]
            isOneToOne: false
            referencedRelation: "roulette_etapes"
            referencedColumns: ["id"]
          },
        ]
      }
      sessions_materiel: {
        Row: {
          created_at: string
          id: string
          login_session: string
          materiel_id: string | null
          pass_session: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          login_session: string
          materiel_id?: string | null
          pass_session: string
        }
        Update: {
          created_at?: string
          id?: string
          login_session?: string
          materiel_id?: string | null
          pass_session?: string
        }
        Relationships: [
          {
            foreignKeyName: "sessions_materiel_materiel_id_fkey"
            columns: ["materiel_id"]
            isOneToOne: false
            referencedRelation: "materiels"
            referencedColumns: ["id"]
          },
        ]
      }
      techniciens: {
        Row: {
          avatar: string | null
          avatar_url: string | null
          ca_total: number | null
          created_at: string | null
          duree_moyenne_intervention: number | null
          email: string
          id: string
          is_auto_entrepreneur: boolean | null
          nom: string
          nombre_interventions: number | null
          prenom: string
          role: string | null
          total_minutes_utilisees: number | null
        }
        ComputedFields: never
        Insert: {
          avatar?: string | null
          avatar_url?: string | null
          ca_total?: number | null
          created_at?: string | null
          duree_moyenne_intervention?: number | null
          email: string
          id?: string
          is_auto_entrepreneur?: boolean | null
          nom: string
          nombre_interventions?: number | null
          prenom: string
          role?: string | null
          total_minutes_utilisees?: number | null
        }
        Update: {
          avatar?: string | null
          avatar_url?: string | null
          ca_total?: number | null
          created_at?: string | null
          duree_moyenne_intervention?: number | null
          email?: string
          id?: string
          is_auto_entrepreneur?: boolean | null
          nom?: string
          nombre_interventions?: number | null
          prenom?: string
          role?: string | null
          total_minutes_utilisees?: number | null
        }
        Relationships: []
      }
      telephones_client: {
        Row: {
          client_id: string | null
          created_at: string | null
          id: string
          nom: string | null
          numero: string
          prenom: string | null
          titre: string | null
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string | null
          id?: string
          nom?: string | null
          numero: string
          prenom?: string | null
          titre?: string | null
        }
        Update: {
          client_id?: string | null
          created_at?: string | null
          id?: string
          nom?: string | null
          numero?: string
          prenom?: string | null
          titre?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "telephones_client_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      temp_client_stats_processing: {
        Row: {
          ca_genere: number | null
          ca_normal: number | null
          ca_trsh: number | null
          client_id: string
          date_stat: string
          delta_debiteurs: number | null
          delta_dette: number | null
          interventions_count: number | null
          minutes_achetees: number | null
          minutes_consommees: number | null
          minutes_restantes: number | null
          pending_total: number | null
          ticket_states: Json | null
        }
        ComputedFields: never
        Insert: {
          ca_genere?: number | null
          ca_normal?: number | null
          ca_trsh?: number | null
          client_id: string
          date_stat: string
          delta_debiteurs?: number | null
          delta_dette?: number | null
          interventions_count?: number | null
          minutes_achetees?: number | null
          minutes_consommees?: number | null
          minutes_restantes?: number | null
          pending_total?: number | null
          ticket_states?: Json | null
        }
        Update: {
          ca_genere?: number | null
          ca_normal?: number | null
          ca_trsh?: number | null
          client_id?: string
          date_stat?: string
          delta_debiteurs?: number | null
          delta_dette?: number | null
          interventions_count?: number | null
          minutes_achetees?: number | null
          minutes_consommees?: number | null
          minutes_restantes?: number | null
          pending_total?: number | null
          ticket_states?: Json | null
        }
        Relationships: []
      }
      ticket_presets: {
        Row: {
          created_at: string | null
          id: string
          is_archived: boolean | null
          minutes_achetees: number
          nom: string
          prix: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          is_archived?: boolean | null
          minutes_achetees: number
          nom: string
          prix: number
        }
        Update: {
          created_at?: string | null
          id?: string
          is_archived?: boolean | null
          minutes_achetees?: number
          nom?: string
          prix?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      acquire_entity_lock: {
        Args: {
          p_entity_id: string
          p_entity_type: string
          p_technicien_id?: string
          p_technicien_nom?: string
        }
        Returns: Json
      }
      archive_client: { Args: { p_client_id: string }; Returns: undefined }
      check_phone_antivirus_eligibility: {
        Args: { p_phone: string }
        Returns: Json
      }
      cleanup_expired_entity_locks: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      consolidate_entreprise_stats: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      delete_client_permanently: {
        Args: { p_client_id: string }
        Returns: undefined
      }
      ensure_entreprise_stats_continuity: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      execute_client_upgrade: {
        Args: { p_client_id: string; p_pack_id?: string; p_token?: string }
        Returns: Json
      }
      execute_post_email_status_transition: {
        Args: {
          p_abonnement_ids?: string[]
          p_client_id?: string
          p_pack_id?: string
        }
        Returns: Json
      }
      get_aggregated_enterprise_stats: {
        Args: { p_from: string; p_granularity: string; p_to: string }
        Returns: Json[]
      }
      get_aggregated_group_stats: {
        Args: { p_from: string; p_granularity: string; p_to: string }
        Returns: Json[]
      }
      get_aggregated_technicien_stats: {
        Args: {
          p_from: string
          p_granularity: string
          p_tech_id: string
          p_to: string
        }
        Returns: Json[]
      }
      get_bdf_global_stats: {
        Args: { p_from: string; p_granularity: string; p_to: string }
        Returns: Json[]
      }
      get_calendar_page: {
        Args: {
          p_client_id?: string
          p_end_date: string
          p_filters?: Json
          p_max_clients?: number
          p_max_items_budget?: number
          p_offset_clients?: number
          p_search?: string
          p_start_date: string
          p_technicien_id?: string
        }
        Returns: Json
      }
      get_dashboard_baselines: { Args: { p_from: string }; Returns: Json }
      get_dashboard_stats_all: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_eligible_roulette_packs: {
        Args: Record<PropertyKey, never>
        Returns: {
          date_end: string
          duration_label: string
          id: string
          nom: string
          remaining_days: number
          remaining_slots: number
          reserved_slots: number
          total_slots: number
        }[]
      }
      get_gip_dashboard_stats: {
        Args: {
          p_from: string
          p_granularity?: string
          p_group_id?: string
          p_to: string
        }
        Returns: Json
      }
      get_gip_technician_stats: {
        Args: {
          p_from: string
          p_granularity?: string
          p_tech_id: string
          p_to: string
        }
        Returns: Json
      }
      get_napali_granularity_stats: {
        Args: { p_from: string; p_granularity?: string; p_to: string }
        Returns: Json[]
      }
      get_roulette_stats_chart: {
        Args: {
          p_end_date?: string
          p_granularity?: string
          p_start_date?: string
        }
        Returns: {
          cgu_views: number
          claimed_count: number
          conversion_rate: number
          period_label: string
          period_start: string
          played_count: number
          total_sessions: number
        }[]
      }
      get_unified_analytics_stats: {
        Args: {
          p_amount_basis?: string
          p_beneficiaire_tech_ids?: string[]
          p_client_ids?: string[]
          p_date_basis?: string
          p_dimension?: string
          p_from: string
          p_granularity?: string
          p_group_ids?: string[]
          p_is_trsh?: boolean
          p_only_interventions?: boolean
          p_only_termine?: boolean
          p_payment_status?: string
          p_payment_statuses?: string[]
          p_point_de_vente_ids?: string[]
          p_sources?: string[]
          p_to: string
          p_vendeur_tech_ids?: string[]
        }
        Returns: Json
      }
      heartbeat_entity_lock: {
        Args: { p_entity_id: string; p_entity_type: string }
        Returns: undefined
      }
      import_factures_achats: { Args: { p_rows: Json }; Returns: Json }
      mark_all_tickets_paid: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      merge_clients: {
        Args: {
          p_chosen_adresse?: string
          p_chosen_catalogue_group_id?: string
          p_chosen_code_postal?: string
          p_chosen_date_anniversaire?: string
          p_chosen_email?: string
          p_chosen_en_lien_avec?: Json
          p_chosen_group_id?: string
          p_chosen_memo_pass?: string
          p_chosen_nom?: string
          p_chosen_note?: string
          p_chosen_numero_tva?: string
          p_chosen_pass?: string
          p_chosen_pays?: string
          p_chosen_point_de_vente_id?: string
          p_chosen_prenom?: string
          p_chosen_siren?: string
          p_chosen_siret?: string
          p_chosen_societe?: string
          p_chosen_ville?: string
          p_source_id: string
          p_target_id: string
        }
        Returns: boolean
      }
      perform_single_intervention_recalc: {
        Args: { p_intervention_id: string }
        Returns: undefined
      }
      purge_expired_catalogue_trash: {
        Args: { retention_days?: number }
        Returns: {
          purged_prestations: number
          purged_produits: number
        }[]
      }
      rebuild_stats_all: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      rebuild_stats_clients: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      rebuild_stats_entreprise: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      rebuild_stats_groups: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      rebuild_stats_techs: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      recalc_fifo_revenu_all: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      recalc_fifo_revenu_prepare: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      recalc_fifo_revenu_single_client: {
        Args: { p_client_id: string }
        Returns: undefined
      }
      recalculate_fifo_for_client: {
        Args: { p_client_id: string }
        Returns: undefined
      }
      recalculate_intervention_ca: {
        Args: { p_intervention_id: string }
        Returns: undefined
      }
      recalculate_intervention_totals_by_id: {
        Args: { p_inter_id: string }
        Returns: undefined
      }
      recompute_all_acquisition_dates: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      recompute_client_pending_from_date: {
        Args: { p_client_id: string; p_from_date: string }
        Returns: undefined
      }
      recompute_client_pending_from_state: {
        Args: { p_client_id: string; p_from_date: string; p_init_state: Json }
        Returns: undefined
      }
      reconstruct_all_stats: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      reconstruct_all_stats_robust: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      reconstruct_client_stats_fifo: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      reconstruct_pending_history_incremental: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      reconstruct_tech_stats: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      refresh_team_stats: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      release_entity_lock: {
        Args: { p_entity_id: string; p_entity_type: string }
        Returns: undefined
      }
      reserve_roulette_abonnement: {
        Args: {
          p_client_id: string
          p_nom_abonnement?: string
          p_pack_id: string
        }
        Returns: Json
      }
      restore_client: { Args: { p_client_id: string }; Returns: undefined }
      sync_technician_stats_from_tickets: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      track_roulette_session: {
        Args: {
          p_client_id?: string
          p_etape_id?: number
          p_has_viewed_cgu?: boolean
          p_ip_address?: string
          p_location?: string
          p_metadata?: Json
          p_montant_gagne?: string
          p_platform?: string
          p_session_id: string
          p_user_agent?: string
        }
        Returns: Json
      }
      update_client_acquisition_date: {
        Args: { p_client_id: string }
        Returns: undefined
      }
      update_single_client_stats: {
        Args: { p_client_id: string; p_date: string }
        Returns: undefined
      }
      upsert_tech_daily_snapshot: {
        Args: { p_date?: string; p_tech_id: string }
        Returns: undefined
      }
    }
    Enums: {
      dashboard_status_type: "a_appeler" | "intervention_necessaire" | "autre"
      intervention_etat: "HS" | "Repare"
      intervention_status: "URGENT" | "STANDARD"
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
      dashboard_status_type: ["a_appeler", "intervention_necessaire", "autre"],
      intervention_etat: ["HS", "Repare"],
      intervention_status: ["URGENT", "STANDARD"],
    },
  },
} as const
