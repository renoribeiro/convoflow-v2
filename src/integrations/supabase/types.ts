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
    PostgrestVersion: "12.2.12"
  }
  public: {
    Tables: {
      account_attendant_price_events: {
        Row: {
          actor_user_id: string | null
          created_at: string
          id: string
          note: string | null
          preco_antes: number | null
          preco_depois: number
          price_id_antes: string | null
          price_id_depois: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          preco_antes?: number | null
          preco_depois: number
          price_id_antes?: string | null
          price_id_depois: string
          tenant_id: string
        }
        Update: {
          actor_user_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          preco_antes?: number | null
          preco_depois?: number
          price_id_antes?: string | null
          price_id_depois?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_attendant_price_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      affiliate_referrals: {
        Row: {
          affiliate_id: string
          created_at: string
          first_payment_date: string | null
          id: string
          referral_date: string
          status: string | null
          tenant_id: string
          total_commission_paid: number | null
        }
        ComputedFields: never
        Insert: {
          affiliate_id: string
          created_at?: string
          first_payment_date?: string | null
          id?: string
          referral_date?: string
          status?: string | null
          tenant_id: string
          total_commission_paid?: number | null
        }
        Update: {
          affiliate_id?: string
          created_at?: string
          first_payment_date?: string | null
          id?: string
          referral_date?: string
          status?: string | null
          tenant_id?: string
          total_commission_paid?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "affiliate_referrals_affiliate_id_fkey"
            columns: ["affiliate_id"]
            isOneToOne: false
            referencedRelation: "affiliates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "affiliate_referrals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      affiliate_stripe_accounts: {
        Row: {
          account_status: string
          affiliate_id: string
          charges_enabled: boolean
          created_at: string
          details_submitted: boolean
          id: string
          payouts_enabled: boolean
          requirements: Json | null
          stripe_account_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_status?: string
          affiliate_id: string
          charges_enabled?: boolean
          created_at?: string
          details_submitted?: boolean
          id?: string
          payouts_enabled?: boolean
          requirements?: Json | null
          stripe_account_id: string
          updated_at?: string
        }
        Update: {
          account_status?: string
          affiliate_id?: string
          charges_enabled?: boolean
          created_at?: string
          details_submitted?: boolean
          id?: string
          payouts_enabled?: boolean
          requirements?: Json | null
          stripe_account_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "affiliate_stripe_accounts_affiliate_id_fkey"
            columns: ["affiliate_id"]
            isOneToOne: false
            referencedRelation: "affiliates"
            referencedColumns: ["id"]
          },
        ]
      }
      affiliates: {
        Row: {
          affiliate_code: string
          commission_rate_first_month: number | null
          commission_rate_recurring: number | null
          created_at: string
          email: string
          id: string
          is_active: boolean | null
          name: string
          stripe_account_id: string | null
          total_commission: number | null
          total_referrals: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          affiliate_code: string
          commission_rate_first_month?: number | null
          commission_rate_recurring?: number | null
          created_at?: string
          email: string
          id?: string
          is_active?: boolean | null
          name: string
          stripe_account_id?: string | null
          total_commission?: number | null
          total_referrals?: number | null
          updated_at?: string
        }
        Update: {
          affiliate_code?: string
          commission_rate_first_month?: number | null
          commission_rate_recurring?: number | null
          created_at?: string
          email?: string
          id?: string
          is_active?: boolean | null
          name?: string
          stripe_account_id?: string | null
          total_commission?: number | null
          total_referrals?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      agentes_ia: {
        Row: {
          contatos: string
          created_at: string
          criado_por: string | null
          followup_ligado: boolean
          followup_sequencia_id: string | null
          funcao: string
          horario: NonNullable<Json>
          id: string
          instancias: string[]
          ligado: boolean
          modo_sugestao: boolean
          nome: string
          passagem: NonNullable<Json>
          site: string | null
          tenant_id: string
          tom: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contatos?: string
          created_at?: string
          criado_por?: string | null
          followup_ligado?: boolean
          followup_sequencia_id?: string | null
          funcao: string
          horario?: NonNullable<Json>
          id?: string
          instancias?: string[]
          ligado?: boolean
          modo_sugestao?: boolean
          nome: string
          passagem?: NonNullable<Json>
          site?: string | null
          tenant_id: string
          tom: string
          updated_at?: string
        }
        Update: {
          contatos?: string
          created_at?: string
          criado_por?: string | null
          followup_ligado?: boolean
          followup_sequencia_id?: string | null
          funcao?: string
          horario?: NonNullable<Json>
          id?: string
          instancias?: string[]
          ligado?: boolean
          modo_sugestao?: boolean
          nome?: string
          passagem?: NonNullable<Json>
          site?: string | null
          tenant_id?: string
          tom?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agentes_ia_followup_sequencia_id_fkey"
            columns: ["followup_sequencia_id"]
            isOneToOne: false
            referencedRelation: "followup_sequences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agentes_ia_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      agentes_ia_conhecimento: {
        Row: {
          agente_id: string
          arquivo_bytes: number | null
          arquivo_caminho: string | null
          arquivo_nome: string | null
          arquivo_tipo: string | null
          caracteres: number | null
          conteudo: string
          created_at: string
          criado_por: string | null
          id: string
          inicio: string | null
          pagina_url: string | null
          tenant_id: string
          tipo: string
          titulo: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agente_id: string
          arquivo_bytes?: number | null
          arquivo_caminho?: string | null
          arquivo_nome?: string | null
          arquivo_tipo?: string | null
          caracteres?: never
          conteudo: string
          created_at?: string
          criado_por?: string | null
          id?: string
          inicio?: never
          pagina_url?: string | null
          tenant_id: string
          tipo: string
          titulo?: string | null
          updated_at?: string
        }
        Update: {
          agente_id?: string
          arquivo_bytes?: number | null
          arquivo_caminho?: string | null
          arquivo_nome?: string | null
          arquivo_tipo?: string | null
          caracteres?: never
          conteudo?: string
          created_at?: string
          criado_por?: string | null
          id?: string
          inicio?: never
          pagina_url?: string | null
          tenant_id?: string
          tipo?: string
          titulo?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agentes_ia_conhecimento_agente_id_fkey"
            columns: ["agente_id"]
            isOneToOne: false
            referencedRelation: "agentes_ia"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agentes_ia_conhecimento_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      agentes_ia_contas: {
        Row: {
          ate: string | null
          atualizado_em: string
          atualizado_por: string | null
          cobrado: boolean
          complemento_ligado: boolean
          gasto: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          ate?: string | null
          atualizado_em?: string
          atualizado_por?: string | null
          cobrado?: boolean
          complemento_ligado?: boolean
          gasto?: string
          tenant_id: string
        }
        Update: {
          ate?: string | null
          atualizado_em?: string
          atualizado_por?: string | null
          cobrado?: boolean
          complemento_ligado?: boolean
          gasto?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agentes_ia_contas_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      agentes_ia_conversas: {
        Row: {
          agente_id: string | null
          conversation_id: string
          created_at: string
          estado: string
          inicio_em: string
          motivo: string | null
          parada_avisada_em: string | null
          passou_em: string | null
          pausado: boolean
          pausado_em: string | null
          pausado_por: string | null
          resumo: string | null
          retomado_em: string | null
          tenant_id: string
          ultima_tratada: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agente_id?: string | null
          conversation_id: string
          created_at?: string
          estado?: string
          inicio_em?: string
          motivo?: string | null
          parada_avisada_em?: string | null
          passou_em?: string | null
          pausado?: boolean
          pausado_em?: string | null
          pausado_por?: string | null
          resumo?: string | null
          retomado_em?: string | null
          tenant_id: string
          ultima_tratada?: string | null
          updated_at?: string
        }
        Update: {
          agente_id?: string | null
          conversation_id?: string
          created_at?: string
          estado?: string
          inicio_em?: string
          motivo?: string | null
          parada_avisada_em?: string | null
          passou_em?: string | null
          pausado?: boolean
          pausado_em?: string | null
          pausado_por?: string | null
          resumo?: string | null
          retomado_em?: string | null
          tenant_id?: string
          ultima_tratada?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agentes_ia_conversas_agente_id_fkey"
            columns: ["agente_id"]
            isOneToOne: false
            referencedRelation: "agentes_ia"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agentes_ia_conversas_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: true
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agentes_ia_conversas_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      agentes_ia_estudos: {
        Row: {
          agente_id: string
          aprovado_em: string | null
          aprovado_por: string | null
          atendente_id: string | null
          avisado_por: string
          conversas: number
          created_at: string
          estado: string
          id: string
          mensagens: number
          meses: number
          resultado: Json | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          agente_id: string
          aprovado_em?: string | null
          aprovado_por?: string | null
          atendente_id?: string | null
          avisado_por: string
          conversas: number
          created_at?: string
          estado?: string
          id?: string
          mensagens: number
          meses: number
          resultado?: Json | null
          tenant_id: string
        }
        Update: {
          agente_id?: string
          aprovado_em?: string | null
          aprovado_por?: string | null
          atendente_id?: string | null
          avisado_por?: string
          conversas?: number
          created_at?: string
          estado?: string
          id?: string
          mensagens?: number
          meses?: number
          resultado?: Json | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agentes_ia_estudos_agente_id_fkey"
            columns: ["agente_id"]
            isOneToOne: false
            referencedRelation: "agentes_ia"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agentes_ia_estudos_atendente_id_fkey"
            columns: ["atendente_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agentes_ia_estudos_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      agentes_ia_gastos: {
        Row: {
          agente_id: string | null
          conta_id: string
          conversation_id: string | null
          cotacao_dolar: number
          created_at: string
          custo_centavos: number
          custo_fonte: string | null
          custo_usd: number
          gasto: string
          id: string
          modelo: string
          modelo_pedido: string | null
          tenant_id: string
          tipo: string
          tokens_entrada: number
          tokens_saida: number
        }
        ComputedFields: never
        Insert: {
          agente_id?: string | null
          conta_id: string
          conversation_id?: string | null
          cotacao_dolar: number
          created_at?: string
          custo_centavos?: number
          custo_fonte?: string | null
          custo_usd?: number
          gasto: string
          id?: string
          modelo: string
          modelo_pedido?: string | null
          tenant_id: string
          tipo: string
          tokens_entrada?: number
          tokens_saida?: number
        }
        Update: {
          agente_id?: string | null
          conta_id?: string
          conversation_id?: string | null
          cotacao_dolar?: number
          created_at?: string
          custo_centavos?: number
          custo_fonte?: string | null
          custo_usd?: number
          gasto?: string
          id?: string
          modelo?: string
          modelo_pedido?: string | null
          tenant_id?: string
          tipo?: string
          tokens_entrada?: number
          tokens_saida?: number
        }
        Relationships: [
          {
            foreignKeyName: "agentes_ia_gastos_agente_id_fkey"
            columns: ["agente_id"]
            isOneToOne: false
            referencedRelation: "agentes_ia"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agentes_ia_gastos_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agentes_ia_gastos_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      agentes_ia_lojas: {
        Row: {
          created_at: string
          liberada: boolean
          observacao: string | null
          tenant_id: string
          teto_avisado_centavos: number | null
          teto_avisado_mes: string | null
          teto_gasto_mensal_centavos: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          liberada?: boolean
          observacao?: string | null
          tenant_id: string
          teto_avisado_centavos?: number | null
          teto_avisado_mes?: string | null
          teto_gasto_mensal_centavos?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          liberada?: boolean
          observacao?: string | null
          tenant_id?: string
          teto_avisado_centavos?: number | null
          teto_avisado_mes?: string | null
          teto_gasto_mensal_centavos?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agentes_ia_lojas_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      agentes_ia_plataforma: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          cotacao_dolar: number
          falha_avisada_dia: string | null
          ia_ligada: boolean
          id: boolean
          modelo_apoio: string
          modelo_conversa: string
          preco_mensal_centavos: number | null
          stripe_preco_id: string | null
          stripe_produto_id: string | null
          stripe_produto_uso_id: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          cotacao_dolar?: number
          falha_avisada_dia?: string | null
          ia_ligada?: boolean
          id?: boolean
          modelo_apoio?: string
          modelo_conversa?: string
          preco_mensal_centavos?: number | null
          stripe_preco_id?: string | null
          stripe_produto_id?: string | null
          stripe_produto_uso_id?: string | null
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          cotacao_dolar?: number
          falha_avisada_dia?: string | null
          ia_ligada?: boolean
          id?: boolean
          modelo_apoio?: string
          modelo_conversa?: string
          preco_mensal_centavos?: number | null
          stripe_preco_id?: string | null
          stripe_produto_id?: string | null
          stripe_produto_uso_id?: string | null
        }
        Relationships: []
      }
      agentes_ia_sites: {
        Row: {
          agente_id: string
          aviso: string | null
          endereco: string
          estado: string
          iniciado_em: string
          lido_por: string | null
          limite_paginas: number
          paginas_lidas: number
          tenant_id: string
          terminado_em: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agente_id: string
          aviso?: string | null
          endereco: string
          estado?: string
          iniciado_em?: string
          lido_por?: string | null
          limite_paginas?: number
          paginas_lidas?: number
          tenant_id: string
          terminado_em?: string | null
          updated_at?: string
        }
        Update: {
          agente_id?: string
          aviso?: string | null
          endereco?: string
          estado?: string
          iniciado_em?: string
          lido_por?: string | null
          limite_paginas?: number
          paginas_lidas?: number
          tenant_id?: string
          terminado_em?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agentes_ia_sites_agente_id_fkey"
            columns: ["agente_id"]
            isOneToOne: true
            referencedRelation: "agentes_ia"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agentes_ia_sites_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      agentes_ia_sugestoes: {
        Row: {
          agente_id: string | null
          conversation_id: string
          created_at: string
          decidido_em: string | null
          decidido_por: string | null
          estado: string
          id: string
          mensagem_id: string | null
          tenant_id: string
          texto: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          agente_id?: string | null
          conversation_id: string
          created_at?: string
          decidido_em?: string | null
          decidido_por?: string | null
          estado?: string
          id?: string
          mensagem_id?: string | null
          tenant_id: string
          texto: string
          tipo?: string
        }
        Update: {
          agente_id?: string | null
          conversation_id?: string
          created_at?: string
          decidido_em?: string | null
          decidido_por?: string | null
          estado?: string
          id?: string
          mensagem_id?: string | null
          tenant_id?: string
          texto?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "agentes_ia_sugestoes_agente_id_fkey"
            columns: ["agente_id"]
            isOneToOne: false
            referencedRelation: "agentes_ia"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agentes_ia_sugestoes_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agentes_ia_sugestoes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      agentes_ia_trechos: {
        Row: {
          agente_id: string
          conhecimento_id: string
          created_at: string
          id: number
          modelo: string | null
          ordem: number
          palavras: unknown
          tenant_id: string
          texto: string
          vetor: string | null
        }
        ComputedFields: never
        Insert: {
          agente_id: string
          conhecimento_id: string
          created_at?: string
          id?: never
          modelo?: string | null
          ordem: number
          palavras?: never
          tenant_id: string
          texto: string
          vetor?: string | null
        }
        Update: {
          agente_id?: string
          conhecimento_id?: string
          created_at?: string
          id?: never
          modelo?: string | null
          ordem?: number
          palavras?: never
          tenant_id?: string
          texto?: string
          vetor?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agentes_ia_trechos_agente_id_fkey"
            columns: ["agente_id"]
            isOneToOne: false
            referencedRelation: "agentes_ia"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agentes_ia_trechos_conhecimento_id_fkey"
            columns: ["conhecimento_id"]
            isOneToOne: false
            referencedRelation: "agentes_ia_conhecimento"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agentes_ia_trechos_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      agentes_ia_uso_mensal: {
        Row: {
          conta_id: string
          created_at: string
          custo_centavos: number
          estado: string
          id: string
          loja: string
          mes: string
          motivo: string | null
          stripe_invoice_id: string | null
          stripe_invoice_item_id: string | null
          tenant_id: string
          tentativas: number
          ultimo_erro: string | null
          updated_at: string
          valor_centavos: number
        }
        ComputedFields: never
        Insert: {
          conta_id: string
          created_at?: string
          custo_centavos: number
          estado: string
          id?: string
          loja: string
          mes: string
          motivo?: string | null
          stripe_invoice_id?: string | null
          stripe_invoice_item_id?: string | null
          tenant_id: string
          tentativas?: number
          ultimo_erro?: string | null
          updated_at?: string
          valor_centavos: number
        }
        Update: {
          conta_id?: string
          created_at?: string
          custo_centavos?: number
          estado?: string
          id?: string
          loja?: string
          mes?: string
          motivo?: string | null
          stripe_invoice_id?: string | null
          stripe_invoice_item_id?: string | null
          tenant_id?: string
          tentativas?: number
          ultimo_erro?: string | null
          updated_at?: string
          valor_centavos?: number
        }
        Relationships: []
      }
      alert_rules: {
        Row: {
          condition_operator: string | null
          cooldown_period: number | null
          created_at: string | null
          created_by: string | null
          description: string | null
          evaluation_window: number | null
          id: string
          is_active: boolean | null
          metric_name: string
          name: string
          notification_channels: Json | null
          severity: string
          threshold_value: number
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          condition_operator?: string | null
          cooldown_period?: number | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          evaluation_window?: number | null
          id?: string
          is_active?: boolean | null
          metric_name: string
          name: string
          notification_channels?: Json | null
          severity: string
          threshold_value: number
          updated_at?: string | null
        }
        Update: {
          condition_operator?: string | null
          cooldown_period?: number | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          evaluation_window?: number | null
          id?: string
          is_active?: boolean | null
          metric_name?: string
          name?: string
          notification_channels?: Json | null
          severity?: string
          threshold_value?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      api_chaves: {
        Row: {
          aceite_em: string
          aceite_versao: string
          conta_id: string
          criada_em: string
          criada_por: string
          dono_profile_id: string
          dono_user_id: string
          escopos: string[]
          expira_em: string
          hash: string
          id: string
          lojas: string[] | null
          nome: string
          prefixo: string
          revogada_em: string | null
          revogada_por: string | null
          ultimo_uso_em: string | null
          ultimo_uso_ip: string | null
        }
        ComputedFields: never
        Insert: {
          aceite_em?: string
          aceite_versao: string
          conta_id: string
          criada_em?: string
          criada_por: string
          dono_profile_id: string
          dono_user_id: string
          escopos: string[]
          expira_em: string
          hash: string
          id?: string
          lojas?: string[] | null
          nome: string
          prefixo: string
          revogada_em?: string | null
          revogada_por?: string | null
          ultimo_uso_em?: string | null
          ultimo_uso_ip?: string | null
        }
        Update: {
          aceite_em?: string
          aceite_versao?: string
          conta_id?: string
          criada_em?: string
          criada_por?: string
          dono_profile_id?: string
          dono_user_id?: string
          escopos?: string[]
          expira_em?: string
          hash?: string
          id?: string
          lojas?: string[] | null
          nome?: string
          prefixo?: string
          revogada_em?: string | null
          revogada_por?: string | null
          ultimo_uso_em?: string | null
          ultimo_uso_ip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "api_chaves_conta_id_fkey"
            columns: ["conta_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "api_chaves_dono_profile_id_fkey"
            columns: ["dono_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      api_limite_uso: {
        Row: {
          chave: string
          expira_em: string
          n: number
        }
        ComputedFields: never
        Insert: {
          chave: string
          expira_em: string
          n: number
        }
        Update: {
          chave?: string
          expira_em?: string
          n?: number
        }
        Relationships: []
      }
      api_registro: {
        Row: {
          canal: string
          chave_id: string | null
          conta_id: string | null
          criado_em: string
          duracao_ms: number | null
          filtros: NonNullable<Json>
          id: number
          ip: string | null
          linhas: number | null
          metodo: string
          midia_ids: string[] | null
          resultado: string | null
          rota: string
          status: number
        }
        ComputedFields: never
        Insert: {
          canal: string
          chave_id?: string | null
          conta_id?: string | null
          criado_em?: string
          duracao_ms?: number | null
          filtros?: NonNullable<Json>
          id?: never
          ip?: string | null
          linhas?: number | null
          metodo: string
          midia_ids?: string[] | null
          resultado?: string | null
          rota: string
          status: number
        }
        Update: {
          canal?: string
          chave_id?: string | null
          conta_id?: string | null
          criado_em?: string
          duracao_ms?: number | null
          filtros?: NonNullable<Json>
          id?: never
          ip?: string | null
          linhas?: number | null
          metodo?: string
          midia_ids?: string[] | null
          resultado?: string | null
          rota?: string
          status?: number
        }
        Relationships: [
          {
            foreignKeyName: "api_registro_chave_id_fkey"
            columns: ["chave_id"]
            isOneToOne: false
            referencedRelation: "api_chaves"
            referencedColumns: ["id"]
          },
        ]
      }
      auth_email_failures: {
        Row: {
          alertado_em: string | null
          created_at: string
          detail: string | null
          error_code: string | null
          error_status: number | null
          id: string
          reason: string
          source: string
        }
        ComputedFields: never
        Insert: {
          alertado_em?: string | null
          created_at?: string
          detail?: string | null
          error_code?: string | null
          error_status?: number | null
          id?: string
          reason: string
          source: string
        }
        Update: {
          alertado_em?: string | null
          created_at?: string
          detail?: string | null
          error_code?: string | null
          error_status?: number | null
          id?: string
          reason?: string
          source?: string
        }
        Relationships: []
      }
      automation_executions: {
        Row: {
          completed_at: string | null
          contact_id: string | null
          current_step: number | null
          error_message: string | null
          execution_data: Json | null
          flow_id: string | null
          id: string
          started_at: string | null
          status: string | null
          tenant_id: string | null
          trigger_data: Json | null
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          contact_id?: string | null
          current_step?: number | null
          error_message?: string | null
          execution_data?: Json | null
          flow_id?: string | null
          id?: string
          started_at?: string | null
          status?: string | null
          tenant_id?: string | null
          trigger_data?: Json | null
        }
        Update: {
          completed_at?: string | null
          contact_id?: string | null
          current_step?: number | null
          error_message?: string | null
          execution_data?: Json | null
          flow_id?: string | null
          id?: string
          started_at?: string | null
          status?: string | null
          tenant_id?: string | null
          trigger_data?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "automation_executions_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_executions_flow_id_fkey"
            columns: ["flow_id"]
            isOneToOne: false
            referencedRelation: "automation_flows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_executions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_flows: {
        Row: {
          active: boolean | null
          created_at: string | null
          created_by: string | null
          description: string | null
          id: string
          name: string
          steps: Json | null
          tenant_id: string | null
          trigger_config: Json | null
          trigger_type: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          id?: string
          name: string
          steps?: Json | null
          tenant_id?: string | null
          trigger_config?: Json | null
          trigger_type: string
          updated_at?: string | null
        }
        Update: {
          active?: boolean | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
          steps?: Json | null
          tenant_id?: string | null
          trigger_config?: Json | null
          trigger_type?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "automation_flows_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_step_logs: {
        Row: {
          completed_at: string | null
          error_message: string | null
          execution_id: string | null
          id: string
          input_data: Json | null
          output_data: Json | null
          started_at: string | null
          status: string | null
          step_config: Json | null
          step_id: string
          step_type: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          error_message?: string | null
          execution_id?: string | null
          id?: string
          input_data?: Json | null
          output_data?: Json | null
          started_at?: string | null
          status?: string | null
          step_config?: Json | null
          step_id: string
          step_type: string
          tenant_id: string
        }
        Update: {
          completed_at?: string | null
          error_message?: string | null
          execution_id?: string | null
          id?: string
          input_data?: Json | null
          output_data?: Json | null
          started_at?: string | null
          status?: string | null
          step_config?: Json | null
          step_id?: string
          step_type?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_step_logs_execution_id_fkey"
            columns: ["execution_id"]
            isOneToOne: false
            referencedRelation: "automation_executions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_step_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_charges: {
        Row: {
          amount_paid_cents: number
          amount_refunded_cents: number
          created_at: string
          currency: string
          fatura_itens: Json | null
          hosted_invoice_url: string | null
          id: string
          invoice_pdf_url: string | null
          nota_status: string
          paid_at: string
          period_end: string | null
          period_start: string | null
          refunded_at: string | null
          stripe_charge_id: string | null
          stripe_customer_id: string | null
          stripe_invoice_id: string
          stripe_payment_intent_id: string | null
          stripe_subscription_id: string | null
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_paid_cents: number
          amount_refunded_cents?: number
          created_at?: string
          currency: string
          fatura_itens?: Json | null
          hosted_invoice_url?: string | null
          id?: string
          invoice_pdf_url?: string | null
          nota_status?: string
          paid_at: string
          period_end?: string | null
          period_start?: string | null
          refunded_at?: string | null
          stripe_charge_id?: string | null
          stripe_customer_id?: string | null
          stripe_invoice_id: string
          stripe_payment_intent_id?: string | null
          stripe_subscription_id?: string | null
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          amount_paid_cents?: number
          amount_refunded_cents?: number
          created_at?: string
          currency?: string
          fatura_itens?: Json | null
          hosted_invoice_url?: string | null
          id?: string
          invoice_pdf_url?: string | null
          nota_status?: string
          paid_at?: string
          period_end?: string | null
          period_start?: string | null
          refunded_at?: string | null
          stripe_charge_id?: string | null
          stripe_customer_id?: string | null
          stripe_invoice_id?: string
          stripe_payment_intent_id?: string | null
          stripe_subscription_id?: string | null
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "billing_charges_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      bug_reports: {
        Row: {
          attachment_type: string | null
          attachment_url: string | null
          created_at: string
          description: string
          id: string
          page_url: string
          store_id: string | null
          tenant_id: string
          user_email: string
          user_id: string
          user_role: string
        }
        ComputedFields: never
        Insert: {
          attachment_type?: string | null
          attachment_url?: string | null
          created_at?: string
          description: string
          id?: string
          page_url: string
          store_id?: string | null
          tenant_id: string
          user_email: string
          user_id: string
          user_role: string
        }
        Update: {
          attachment_type?: string | null
          attachment_url?: string | null
          created_at?: string
          description?: string
          id?: string
          page_url?: string
          store_id?: string | null
          tenant_id?: string
          user_email?: string
          user_id?: string
          user_role?: string
        }
        Relationships: [
          {
            foreignKeyName: "bug_reports_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bug_reports_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_dispatch_queue: {
        Row: {
          campaign_id: string
          contact_id: string
          created_at: string
          error_message: string | null
          id: string
          message_text: string
          scheduled_at: string
          sent_at: string | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          contact_id: string
          created_at?: string
          error_message?: string | null
          id?: string
          message_text: string
          scheduled_at: string
          sent_at?: string | null
          status?: string | null
        }
        Update: {
          campaign_id?: string
          contact_id?: string
          created_at?: string
          error_message?: string | null
          id?: string
          message_text?: string
          scheduled_at?: string
          sent_at?: string | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campaign_dispatch_queue_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "mass_message_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_dispatch_queue_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_executions: {
        Row: {
          attempts: number
          campaign_id: string
          contact_id: string | null
          contact_identifier: string | null
          contact_name: string | null
          created_at: string
          delivered_at: string | null
          error_message: string | null
          failed_at: string | null
          id: string
          job_id: string | null
          message_text: string
          provider_message_id: string | null
          read_at: string | null
          replied_at: string | null
          scheduled_at: string
          sent_at: string | null
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          campaign_id: string
          contact_id?: string | null
          contact_identifier?: string | null
          contact_name?: string | null
          created_at?: string
          delivered_at?: string | null
          error_message?: string | null
          failed_at?: string | null
          id?: string
          job_id?: string | null
          message_text: string
          provider_message_id?: string | null
          read_at?: string | null
          replied_at?: string | null
          scheduled_at: string
          sent_at?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          campaign_id?: string
          contact_id?: string | null
          contact_identifier?: string | null
          contact_name?: string | null
          created_at?: string
          delivered_at?: string | null
          error_message?: string | null
          failed_at?: string | null
          id?: string
          job_id?: string | null
          message_text?: string
          provider_message_id?: string | null
          read_at?: string | null
          replied_at?: string | null
          scheduled_at?: string
          sent_at?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_executions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "mass_message_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_executions_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_executions_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "job_queue"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_executions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_imports: {
        Row: {
          campaign_id: string | null
          contacts: NonNullable<Json>
          created_at: string
          created_by: string | null
          errors: NonNullable<Json>
          file_name: string
          file_url: string | null
          id: string
          invalid_rows: number
          status: string
          tenant_id: string
          total_rows: number
          valid_rows: number
        }
        ComputedFields: never
        Insert: {
          campaign_id?: string | null
          contacts?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          errors?: NonNullable<Json>
          file_name: string
          file_url?: string | null
          id?: string
          invalid_rows?: number
          status?: string
          tenant_id: string
          total_rows?: number
          valid_rows?: number
        }
        Update: {
          campaign_id?: string | null
          contacts?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          errors?: NonNullable<Json>
          file_name?: string
          file_url?: string | null
          id?: string
          invalid_rows?: number
          status?: string
          tenant_id?: string
          total_rows?: number
          valid_rows?: number
        }
        Relationships: [
          {
            foreignKeyName: "campaign_imports_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "mass_message_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_imports_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_messages: {
        Row: {
          campaign_id: string
          created_at: string
          id: string
          message_text: string
          weight: number | null
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          id?: string
          message_text: string
          weight?: number | null
        }
        Update: {
          campaign_id?: string
          created_at?: string
          id?: string
          message_text?: string
          weight?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "campaign_messages_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "mass_message_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_metrics: {
        Row: {
          campaign_id: string
          conversion_rate: number
          delivery_rate: number
          id: string
          read_rate: number
          reply_rate: number
          tenant_id: string
          total_contacts: number
          total_delivered: number
          total_failed: number
          total_pending: number
          total_read: number
          total_replied: number
          total_sent: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          conversion_rate?: number
          delivery_rate?: number
          id?: string
          read_rate?: number
          reply_rate?: number
          tenant_id: string
          total_contacts?: number
          total_delivered?: number
          total_failed?: number
          total_pending?: number
          total_read?: number
          total_replied?: number
          total_sent?: number
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          conversion_rate?: number
          delivery_rate?: number
          id?: string
          read_rate?: number
          reply_rate?: number
          tenant_id?: string
          total_contacts?: number
          total_delivered?: number
          total_failed?: number
          total_pending?: number
          total_read?: number
          total_replied?: number
          total_sent?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_metrics_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: true
            referencedRelation: "mass_message_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_metrics_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          company_id: string
          created_at: string | null
          id: string
          message_template: string
          name: string
          status: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string | null
          id?: string
          message_template: string
          name: string
          status?: string | null
        }
        Update: {
          company_id?: string
          created_at?: string | null
          id?: string
          message_template?: string
          name?: string
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      chatbot_edges: {
        Row: {
          chatbot_id: string
          created_at: string
          id: string
          label: string | null
          source_handle: string | null
          source_node_id: string
          target_node_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          chatbot_id: string
          created_at?: string
          id?: string
          label?: string | null
          source_handle?: string | null
          source_node_id: string
          target_node_id: string
          tenant_id: string
        }
        Update: {
          chatbot_id?: string
          created_at?: string
          id?: string
          label?: string | null
          source_handle?: string | null
          source_node_id?: string
          target_node_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chatbot_edges_chatbot_id_fkey"
            columns: ["chatbot_id"]
            isOneToOne: false
            referencedRelation: "chatbots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chatbot_edges_source_node_id_fkey"
            columns: ["source_node_id"]
            isOneToOne: false
            referencedRelation: "chatbot_nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chatbot_edges_target_node_id_fkey"
            columns: ["target_node_id"]
            isOneToOne: false
            referencedRelation: "chatbot_nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chatbot_edges_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      chatbot_nodes: {
        Row: {
          chatbot_id: string
          created_at: string
          data: NonNullable<Json>
          id: string
          node_type: Database["public"]["Enums"]["chatbot_node_type"]
          position_x: number
          position_y: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          chatbot_id: string
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          node_type: Database["public"]["Enums"]["chatbot_node_type"]
          position_x?: number
          position_y?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          chatbot_id?: string
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          node_type?: Database["public"]["Enums"]["chatbot_node_type"]
          position_x?: number
          position_y?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chatbot_nodes_chatbot_id_fkey"
            columns: ["chatbot_id"]
            isOneToOne: false
            referencedRelation: "chatbots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chatbot_nodes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      chatbot_sessions: {
        Row: {
          awaiting_input: boolean
          chatbot_id: string
          contact_id: string
          current_node_id: string | null
          ended_at: string | null
          id: string
          last_activity_at: string
          started_at: string
          status: Database["public"]["Enums"]["chatbot_session_status"]
          tenant_id: string
          updated_at: string
          variables: NonNullable<Json>
          whatsapp_instance_id: string | null
        }
        ComputedFields: never
        Insert: {
          awaiting_input?: boolean
          chatbot_id: string
          contact_id: string
          current_node_id?: string | null
          ended_at?: string | null
          id?: string
          last_activity_at?: string
          started_at?: string
          status?: Database["public"]["Enums"]["chatbot_session_status"]
          tenant_id: string
          updated_at?: string
          variables?: NonNullable<Json>
          whatsapp_instance_id?: string | null
        }
        Update: {
          awaiting_input?: boolean
          chatbot_id?: string
          contact_id?: string
          current_node_id?: string | null
          ended_at?: string | null
          id?: string
          last_activity_at?: string
          started_at?: string
          status?: Database["public"]["Enums"]["chatbot_session_status"]
          tenant_id?: string
          updated_at?: string
          variables?: NonNullable<Json>
          whatsapp_instance_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chatbot_sessions_chatbot_id_fkey"
            columns: ["chatbot_id"]
            isOneToOne: false
            referencedRelation: "chatbots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chatbot_sessions_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chatbot_sessions_current_node_id_fkey"
            columns: ["current_node_id"]
            isOneToOne: false
            referencedRelation: "chatbot_nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chatbot_sessions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chatbot_sessions_whatsapp_instance_id_fkey"
            columns: ["whatsapp_instance_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      chatbot_triggers: {
        Row: {
          chatbot_id: string
          created_at: string
          id: string
          is_active: boolean
          tenant_id: string
          trigger_type: Database["public"]["Enums"]["chatbot_trigger_type"]
          trigger_value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          chatbot_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          tenant_id: string
          trigger_type: Database["public"]["Enums"]["chatbot_trigger_type"]
          trigger_value?: NonNullable<Json>
        }
        Update: {
          chatbot_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          tenant_id?: string
          trigger_type?: Database["public"]["Enums"]["chatbot_trigger_type"]
          trigger_value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "chatbot_triggers_chatbot_id_fkey"
            columns: ["chatbot_id"]
            isOneToOne: false
            referencedRelation: "chatbots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chatbot_triggers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      chatbot_variables: {
        Row: {
          chatbot_id: string
          created_at: string
          default_value: string | null
          id: string
          name: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          chatbot_id: string
          created_at?: string
          default_value?: string | null
          id?: string
          name: string
          tenant_id: string
        }
        Update: {
          chatbot_id?: string
          created_at?: string
          default_value?: string | null
          id?: string
          name?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chatbot_variables_chatbot_id_fkey"
            columns: ["chatbot_id"]
            isOneToOne: false
            referencedRelation: "chatbots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chatbot_variables_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      chatbots: {
        Row: {
          builder_version: number
          conditions: Json | null
          created_at: string
          delay_seconds: number | null
          description: string | null
          id: string
          is_active: boolean | null
          is_published: boolean
          media_url: string | null
          name: string
          priority: number | null
          response_message: string | null
          response_type: string | null
          tenant_id: string
          trigger_phrases: string[] | null
          trigger_type: string
          updated_at: string
          variables: Json | null
          whatsapp_instance_id: string | null
        }
        ComputedFields: never
        Insert: {
          builder_version?: number
          conditions?: Json | null
          created_at?: string
          delay_seconds?: number | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          is_published?: boolean
          media_url?: string | null
          name: string
          priority?: number | null
          response_message?: string | null
          response_type?: string | null
          tenant_id: string
          trigger_phrases?: string[] | null
          trigger_type?: string
          updated_at?: string
          variables?: Json | null
          whatsapp_instance_id?: string | null
        }
        Update: {
          builder_version?: number
          conditions?: Json | null
          created_at?: string
          delay_seconds?: number | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          is_published?: boolean
          media_url?: string | null
          name?: string
          priority?: number | null
          response_message?: string | null
          response_type?: string | null
          tenant_id?: string
          trigger_phrases?: string[] | null
          trigger_type?: string
          updated_at?: string
          variables?: Json | null
          whatsapp_instance_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chatbots_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chatbots_whatsapp_instance_id_fkey"
            columns: ["whatsapp_instance_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      commission_calculations: {
        Row: {
          affiliate_id: string
          base_amount: number
          billing_period_end: string | null
          billing_period_start: string | null
          calculation_type: string
          commission_amount: number
          commission_rate: number
          created_at: string
          id: string
          payment_id: string | null
          referral_id: string | null
        }
        ComputedFields: never
        Insert: {
          affiliate_id: string
          base_amount: number
          billing_period_end?: string | null
          billing_period_start?: string | null
          calculation_type: string
          commission_amount: number
          commission_rate: number
          created_at?: string
          id?: string
          payment_id?: string | null
          referral_id?: string | null
        }
        Update: {
          affiliate_id?: string
          base_amount?: number
          billing_period_end?: string | null
          billing_period_start?: string | null
          calculation_type?: string
          commission_amount?: number
          commission_rate?: number
          created_at?: string
          id?: string
          payment_id?: string | null
          referral_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "commission_calculations_affiliate_id_fkey"
            columns: ["affiliate_id"]
            isOneToOne: false
            referencedRelation: "affiliates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commission_calculations_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "commission_payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commission_calculations_referral_id_fkey"
            columns: ["referral_id"]
            isOneToOne: false
            referencedRelation: "affiliate_referrals"
            referencedColumns: ["id"]
          },
        ]
      }
      commission_payments: {
        Row: {
          affiliate_id: string
          amount: number
          created_at: string
          currency: string
          description: string | null
          id: string
          metadata: Json | null
          paid_at: string | null
          status: string
          stripe_payout_id: string | null
          stripe_transfer_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          affiliate_id: string
          amount: number
          created_at?: string
          currency?: string
          description?: string | null
          id?: string
          metadata?: Json | null
          paid_at?: string | null
          status?: string
          stripe_payout_id?: string | null
          stripe_transfer_id?: string | null
          updated_at?: string
        }
        Update: {
          affiliate_id?: string
          amount?: number
          created_at?: string
          currency?: string
          description?: string | null
          id?: string
          metadata?: Json | null
          paid_at?: string | null
          status?: string
          stripe_payout_id?: string | null
          stripe_transfer_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "commission_payments_affiliate_id_fkey"
            columns: ["affiliate_id"]
            isOneToOne: false
            referencedRelation: "affiliates"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          created_at: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      company_users: {
        Row: {
          company_id: string
          role: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          role?: string | null
          user_id: string
        }
        Update: {
          company_id?: string
          role?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_users_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_link_events: {
        Row: {
          by_profile_id: string | null
          created_at: string
          details: NonNullable<Json>
          id: number
          instagram_contact_id: string
          kind: string
          link_id: string
          tenant_id: string
          whatsapp_contact_id: string
        }
        ComputedFields: never
        Insert: {
          by_profile_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: never
          instagram_contact_id: string
          kind: string
          link_id: string
          tenant_id: string
          whatsapp_contact_id: string
        }
        Update: {
          by_profile_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: never
          instagram_contact_id?: string
          kind?: string
          link_id?: string
          tenant_id?: string
          whatsapp_contact_id?: string
        }
        Relationships: []
      }
      contact_links: {
        Row: {
          id: string
          instagram_contact_id: string
          linked_at: string
          linked_by: string | null
          tenant_id: string
          whatsapp_contact_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          instagram_contact_id: string
          linked_at?: string
          linked_by?: string | null
          tenant_id: string
          whatsapp_contact_id: string
        }
        Update: {
          id?: string
          instagram_contact_id?: string
          linked_at?: string
          linked_by?: string | null
          tenant_id?: string
          whatsapp_contact_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_links_instagram_contact_id_fkey"
            columns: ["instagram_contact_id"]
            isOneToOne: true
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_links_linked_by_fkey"
            columns: ["linked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_links_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_links_whatsapp_contact_id_fkey"
            columns: ["whatsapp_contact_id"]
            isOneToOne: true
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_tags: {
        Row: {
          contact_id: string
          created_at: string
          tag_id: string
        }
        ComputedFields: never
        Insert: {
          contact_id: string
          created_at?: string
          tag_id: string
        }
        Update: {
          contact_id?: string
          created_at?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_tags_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      contacts: {
        Row: {
          aguarda_cliente: boolean
          avatar_url: string | null
          channel: string
          created_at: string
          current_flow_step_id_temp: string | null
          current_stage_id: string | null
          custom_fields: NonNullable<Json>
          email: string | null
          external_id: string
          first_message: string | null
          id: string
          is_blocked: boolean | null
          last_interaction_at: string | null
          lead_source_id: string | null
          name: string | null
          name_source: string | null
          nasceu_do_celular_em: string | null
          notes: string | null
          opt_in_at: string | null
          opt_in_mass_message: boolean
          opt_in_source: string | null
          opt_out_at: string | null
          opt_out_mass_message: boolean | null
          opt_out_source: string | null
          phone: string | null
          profile_checked_at: string | null
          profile_status: string | null
          source_details: Json | null
          stage_entered_at: string | null
          tenant_id: string
          updated_at: string
          username: string | null
          whatsapp_instance_id: string | null
        }
        ComputedFields: never
        Insert: {
          aguarda_cliente?: boolean
          avatar_url?: string | null
          channel?: string
          created_at?: string
          current_flow_step_id_temp?: string | null
          current_stage_id?: string | null
          custom_fields?: NonNullable<Json>
          email?: string | null
          external_id: string
          first_message?: string | null
          id?: string
          is_blocked?: boolean | null
          last_interaction_at?: string | null
          lead_source_id?: string | null
          name?: string | null
          name_source?: string | null
          nasceu_do_celular_em?: string | null
          notes?: string | null
          opt_in_at?: string | null
          opt_in_mass_message?: boolean
          opt_in_source?: string | null
          opt_out_at?: string | null
          opt_out_mass_message?: boolean | null
          opt_out_source?: string | null
          phone?: string | null
          profile_checked_at?: string | null
          profile_status?: string | null
          source_details?: Json | null
          stage_entered_at?: string | null
          tenant_id: string
          updated_at?: string
          username?: string | null
          whatsapp_instance_id?: string | null
        }
        Update: {
          aguarda_cliente?: boolean
          avatar_url?: string | null
          channel?: string
          created_at?: string
          current_flow_step_id_temp?: string | null
          current_stage_id?: string | null
          custom_fields?: NonNullable<Json>
          email?: string | null
          external_id?: string
          first_message?: string | null
          id?: string
          is_blocked?: boolean | null
          last_interaction_at?: string | null
          lead_source_id?: string | null
          name?: string | null
          name_source?: string | null
          nasceu_do_celular_em?: string | null
          notes?: string | null
          opt_in_at?: string | null
          opt_in_mass_message?: boolean
          opt_in_source?: string | null
          opt_out_at?: string | null
          opt_out_mass_message?: boolean | null
          opt_out_source?: string | null
          phone?: string | null
          profile_checked_at?: string | null
          profile_status?: string | null
          source_details?: Json | null
          stage_entered_at?: string | null
          tenant_id?: string
          updated_at?: string
          username?: string | null
          whatsapp_instance_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contacts_current_stage_id_fkey"
            columns: ["current_stage_id"]
            isOneToOne: false
            referencedRelation: "funnel_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_lead_source_id_fkey"
            columns: ["lead_source_id"]
            isOneToOne: false
            referencedRelation: "lead_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_whatsapp_instance_id_fkey"
            columns: ["whatsapp_instance_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_assignment_events: {
        Row: {
          by_profile_id: string | null
          conversation_id: string
          created_at: string
          from_profile_id: string | null
          id: number
          kind: string
          tenant_id: string
          to_profile_id: string | null
        }
        ComputedFields: never
        Insert: {
          by_profile_id?: string | null
          conversation_id: string
          created_at?: string
          from_profile_id?: string | null
          id?: never
          kind: string
          tenant_id: string
          to_profile_id?: string | null
        }
        Update: {
          by_profile_id?: string | null
          conversation_id?: string
          created_at?: string
          from_profile_id?: string | null
          id?: never
          kind?: string
          tenant_id?: string
          to_profile_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversation_assignment_events_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_participants: {
        Row: {
          conversation_id: string
          first_at: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          first_at?: string
          profile_id: string
        }
        Update: {
          conversation_id?: string
          first_at?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_participants_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_participants_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_rotation: {
        Row: {
          created_at: string
          credit: number
          percent: number
          profile_id: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credit?: number
          percent?: number
          profile_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          credit?: number
          percent?: number
          profile_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_rotation_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_rotation_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          assigned_at: string | null
          assigned_by: string | null
          assigned_profile_id: string | null
          auto_transfer_count: number
          auto_transfer_last_at: string | null
          channel: string
          contact_id: string
          created_at: string | null
          id: string
          is_archived: boolean | null
          last_message_at: string | null
          last_message_content: string | null
          last_message_direction: string | null
          last_message_status: string | null
          last_message_type: string | null
          response_rule_escalated_at: string | null
          sla_muted_at: string | null
          sla_muted_by: string | null
          tenant_id: string
          unread_count: number | null
          updated_at: string | null
          whatsapp_instance_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string | null
          assigned_by?: string | null
          assigned_profile_id?: string | null
          auto_transfer_count?: number
          auto_transfer_last_at?: string | null
          channel?: string
          contact_id: string
          created_at?: string | null
          id?: string
          is_archived?: boolean | null
          last_message_at?: string | null
          last_message_content?: string | null
          last_message_direction?: string | null
          last_message_status?: string | null
          last_message_type?: string | null
          response_rule_escalated_at?: string | null
          sla_muted_at?: string | null
          sla_muted_by?: string | null
          tenant_id: string
          unread_count?: number | null
          updated_at?: string | null
          whatsapp_instance_id?: string | null
        }
        Update: {
          assigned_at?: string | null
          assigned_by?: string | null
          assigned_profile_id?: string | null
          auto_transfer_count?: number
          auto_transfer_last_at?: string | null
          channel?: string
          contact_id?: string
          created_at?: string | null
          id?: string
          is_archived?: boolean | null
          last_message_at?: string | null
          last_message_content?: string | null
          last_message_direction?: string | null
          last_message_status?: string | null
          last_message_type?: string | null
          response_rule_escalated_at?: string | null
          sla_muted_at?: string | null
          sla_muted_by?: string | null
          tenant_id?: string
          unread_count?: number | null
          updated_at?: string | null
          whatsapp_instance_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversations_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_assigned_profile_id_fkey"
            columns: ["assigned_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_whatsapp_instance_id_fkey"
            columns: ["whatsapp_instance_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      coupons: {
        Row: {
          code: string
          created_at: string
          current_uses: number | null
          discount_type: string
          discount_value: number
          duration: string
          duration_in_months: number | null
          id: string
          is_active: boolean | null
          max_uses: number | null
          stripe_coupon_id: string | null
          stripe_promotion_code_id: string | null
          updated_at: string
          valid_from: string | null
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          current_uses?: number | null
          discount_type: string
          discount_value: number
          duration?: string
          duration_in_months?: number | null
          id?: string
          is_active?: boolean | null
          max_uses?: number | null
          stripe_coupon_id?: string | null
          stripe_promotion_code_id?: string | null
          updated_at?: string
          valid_from?: string | null
          valid_until?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          current_uses?: number | null
          discount_type?: string
          discount_value?: number
          duration?: string
          duration_in_months?: number | null
          id?: string
          is_active?: boolean | null
          max_uses?: number | null
          stripe_coupon_id?: string | null
          stripe_promotion_code_id?: string | null
          updated_at?: string
          valid_from?: string | null
          valid_until?: string | null
        }
        Relationships: []
      }
      documentos_com_teste: {
        Row: {
          documento_hash: string
          registrado_em: string
        }
        ComputedFields: never
        Insert: {
          documento_hash: string
          registrado_em?: string
        }
        Update: {
          documento_hash?: string
          registrado_em?: string
        }
        Relationships: []
      }
      evolution_api_instances: {
        Row: {
          api_key: string | null
          company_id: string
          connection_status: string | null
          created_at: string | null
          id: string
          instance_name: string
          last_connected_at: string | null
          qr_code: string | null
          server_url: string
        }
        ComputedFields: never
        Insert: {
          api_key?: string | null
          company_id: string
          connection_status?: string | null
          created_at?: string | null
          id?: string
          instance_name: string
          last_connected_at?: string | null
          qr_code?: string | null
          server_url: string
        }
        Update: {
          api_key?: string | null
          company_id?: string
          connection_status?: string | null
          created_at?: string | null
          id?: string
          instance_name?: string
          last_connected_at?: string | null
          qr_code?: string | null
          server_url?: string
        }
        Relationships: [
          {
            foreignKeyName: "evolution_api_instances_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      follow_up_sequences: {
        Row: {
          created_at: string
          description: string | null
          funnel_stage_id: string
          id: string
          is_active: boolean | null
          name: string
          tenant_id: string
          updated_at: string
          whatsapp_instance_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          funnel_stage_id: string
          id?: string
          is_active?: boolean | null
          name: string
          tenant_id: string
          updated_at?: string
          whatsapp_instance_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          funnel_stage_id?: string
          id?: string
          is_active?: boolean | null
          name?: string
          tenant_id?: string
          updated_at?: string
          whatsapp_instance_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "follow_up_sequences_funnel_stage_id_fkey"
            columns: ["funnel_stage_id"]
            isOneToOne: false
            referencedRelation: "funnel_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follow_up_sequences_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follow_up_sequences_whatsapp_instance_id_fkey"
            columns: ["whatsapp_instance_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      follow_up_steps: {
        Row: {
          conditions: Json | null
          created_at: string
          delay_hours: number
          id: string
          is_active: boolean | null
          media_url: string | null
          message_text: string
          message_type: string | null
          order: number
          sequence_id: string
        }
        ComputedFields: never
        Insert: {
          conditions?: Json | null
          created_at?: string
          delay_hours: number
          id?: string
          is_active?: boolean | null
          media_url?: string | null
          message_text: string
          message_type?: string | null
          order: number
          sequence_id: string
        }
        Update: {
          conditions?: Json | null
          created_at?: string
          delay_hours?: number
          id?: string
          is_active?: boolean | null
          media_url?: string | null
          message_text?: string
          message_type?: string | null
          order?: number
          sequence_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "follow_up_steps_sequence_id_fkey"
            columns: ["sequence_id"]
            isOneToOne: false
            referencedRelation: "follow_up_sequences"
            referencedColumns: ["id"]
          },
        ]
      }
      followup_sequence_enrollments: {
        Row: {
          agente_ia_id: string | null
          assigned_to: string | null
          contact_id: string
          created_at: string
          current_step: number
          enrolled_at: string
          id: string
          next_run_at: string | null
          sequence_id: string
          status: string
          steps_snapshot: Json | null
          stopped_at: string | null
          stopped_reason: string | null
          tenant_id: string
          updated_at: string
          waiting_on_followup_id: string | null
          whatsapp_instance_id: string | null
        }
        ComputedFields: never
        Insert: {
          agente_ia_id?: string | null
          assigned_to?: string | null
          contact_id: string
          created_at?: string
          current_step?: number
          enrolled_at?: string
          id?: string
          next_run_at?: string | null
          sequence_id: string
          status?: string
          steps_snapshot?: Json | null
          stopped_at?: string | null
          stopped_reason?: string | null
          tenant_id: string
          updated_at?: string
          waiting_on_followup_id?: string | null
          whatsapp_instance_id?: string | null
        }
        Update: {
          agente_ia_id?: string | null
          assigned_to?: string | null
          contact_id?: string
          created_at?: string
          current_step?: number
          enrolled_at?: string
          id?: string
          next_run_at?: string | null
          sequence_id?: string
          status?: string
          steps_snapshot?: Json | null
          stopped_at?: string | null
          stopped_reason?: string | null
          tenant_id?: string
          updated_at?: string
          waiting_on_followup_id?: string | null
          whatsapp_instance_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "followup_sequence_enrollments_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_sequence_enrollments_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_sequence_enrollments_sequence_id_fkey"
            columns: ["sequence_id"]
            isOneToOne: false
            referencedRelation: "followup_sequences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_sequence_enrollments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_sequence_enrollments_waiting_on_followup_id_fkey"
            columns: ["waiting_on_followup_id"]
            isOneToOne: false
            referencedRelation: "individual_followups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_sequence_enrollments_waiting_on_followup_id_fkey"
            columns: ["waiting_on_followup_id"]
            isOneToOne: false
            referencedRelation: "v_followups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_sequence_enrollments_whatsapp_instance_id_fkey"
            columns: ["whatsapp_instance_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      followup_sequence_steps: {
        Row: {
          action_type: string
          created_at: string
          delay_amount: number
          delay_unit: string
          id: string
          message_body: string | null
          sequence_id: string
          step_order: number
          task_priority: string | null
          task_title: string | null
          template_language: string | null
          template_name: string | null
          template_params: Json | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action_type: string
          created_at?: string
          delay_amount?: number
          delay_unit?: string
          id?: string
          message_body?: string | null
          sequence_id: string
          step_order: number
          task_priority?: string | null
          task_title?: string | null
          template_language?: string | null
          template_name?: string | null
          template_params?: Json | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          action_type?: string
          created_at?: string
          delay_amount?: number
          delay_unit?: string
          id?: string
          message_body?: string | null
          sequence_id?: string
          step_order?: number
          task_priority?: string | null
          task_title?: string | null
          template_language?: string | null
          template_name?: string | null
          template_params?: Json | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "followup_sequence_steps_sequence_id_fkey"
            columns: ["sequence_id"]
            isOneToOne: false
            referencedRelation: "followup_sequences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_sequence_steps_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      followup_sequences: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_active: boolean
          name: string
          stop_on_reply: boolean
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          stop_on_reply?: boolean
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          stop_on_reply?: boolean
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "followup_sequences_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_sequences_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      funnel_stages: {
        Row: {
          color: string | null
          created_at: string
          description: string | null
          id: string
          is_final: boolean | null
          name: string
          order: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_final?: boolean | null
          name: string
          order?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_final?: boolean | null
          name?: string
          order?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "funnel_stages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      individual_followups: {
        Row: {
          assigned_to: string | null
          attempts: number
          cancelled_at: string | null
          completed_at: string | null
          contact_id: string
          created_at: string
          created_by_automation: boolean
          due_date: string
          error_message: string | null
          id: string
          last_sent_at: string | null
          message_body: string | null
          mode: string
          notes: string | null
          parent_followup_id: string | null
          priority: string
          provider_message_id: string | null
          recurring: boolean | null
          recurring_count: number | null
          recurring_end_date: string | null
          recurring_interval: number | null
          recurring_type: string | null
          scheduled_at: string | null
          sequence_enrollment_id: string | null
          sequence_step_order: number | null
          source: string | null
          status: string | null
          tags: string[]
          task: string
          template_language: string | null
          template_name: string | null
          template_params: Json | null
          tenant_id: string
          type: string
          updated_at: string
          whatsapp_instance_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          attempts?: number
          cancelled_at?: string | null
          completed_at?: string | null
          contact_id: string
          created_at?: string
          created_by_automation?: boolean
          due_date: string
          error_message?: string | null
          id?: string
          last_sent_at?: string | null
          message_body?: string | null
          mode?: string
          notes?: string | null
          parent_followup_id?: string | null
          priority: string
          provider_message_id?: string | null
          recurring?: boolean | null
          recurring_count?: number | null
          recurring_end_date?: string | null
          recurring_interval?: number | null
          recurring_type?: string | null
          scheduled_at?: string | null
          sequence_enrollment_id?: string | null
          sequence_step_order?: number | null
          source?: string | null
          status?: string | null
          tags?: string[]
          task: string
          template_language?: string | null
          template_name?: string | null
          template_params?: Json | null
          tenant_id: string
          type: string
          updated_at?: string
          whatsapp_instance_id?: string | null
        }
        Update: {
          assigned_to?: string | null
          attempts?: number
          cancelled_at?: string | null
          completed_at?: string | null
          contact_id?: string
          created_at?: string
          created_by_automation?: boolean
          due_date?: string
          error_message?: string | null
          id?: string
          last_sent_at?: string | null
          message_body?: string | null
          mode?: string
          notes?: string | null
          parent_followup_id?: string | null
          priority?: string
          provider_message_id?: string | null
          recurring?: boolean | null
          recurring_count?: number | null
          recurring_end_date?: string | null
          recurring_interval?: number | null
          recurring_type?: string | null
          scheduled_at?: string | null
          sequence_enrollment_id?: string | null
          sequence_step_order?: number | null
          source?: string | null
          status?: string | null
          tags?: string[]
          task?: string
          template_language?: string | null
          template_name?: string | null
          template_params?: Json | null
          tenant_id?: string
          type?: string
          updated_at?: string
          whatsapp_instance_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "individual_followups_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "individual_followups_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "individual_followups_parent_followup_id_fkey"
            columns: ["parent_followup_id"]
            isOneToOne: false
            referencedRelation: "individual_followups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "individual_followups_parent_followup_id_fkey"
            columns: ["parent_followup_id"]
            isOneToOne: false
            referencedRelation: "v_followups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "individual_followups_sequence_enrollment_fk"
            columns: ["sequence_enrollment_id"]
            isOneToOne: false
            referencedRelation: "followup_sequence_enrollments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "individual_followups_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "individual_followups_whatsapp_instance_id_fkey"
            columns: ["whatsapp_instance_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      instagram_connection_alerts: {
        Row: {
          created_at: string
          instance_id: string
          milestone: string
          recipients: number
          tenant_id: string
          token_expires_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          instance_id: string
          milestone: string
          recipients?: number
          tenant_id: string
          token_expires_at: string
        }
        Update: {
          created_at?: string
          instance_id?: string
          milestone?: string
          recipients?: number
          tenant_id?: string
          token_expires_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "instagram_connection_alerts_instance_id_fkey"
            columns: ["instance_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      instagram_echo_claims: {
        Row: {
          created_at: string
          kind: string
          message_id: string
          mid: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          kind: string
          message_id: string
          mid: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          kind?: string
          message_id?: string
          mid?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "instagram_echo_claims_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: true
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      instagram_message_meta_times: {
        Row: {
          message_id: string
          meta_ts: string | null
          recorded_at: string
        }
        ComputedFields: never
        Insert: {
          message_id: string
          meta_ts?: string | null
          recorded_at?: string
        }
        Update: {
          message_id?: string
          meta_ts?: string | null
          recorded_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "instagram_message_meta_times_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: true
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      instagram_oauth_states: {
        Row: {
          claimed_at: string | null
          committed_at: string | null
          created_at: string
          expires_at: string
          id: string
          instance_id: string | null
          outcome: string | null
          redirect_uri: string
          return_to: string
          state_hash: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string | null
          committed_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
          instance_id?: string | null
          outcome?: string | null
          redirect_uri: string
          return_to: string
          state_hash: string
          tenant_id: string
          user_id: string
        }
        Update: {
          claimed_at?: string | null
          committed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          instance_id?: string | null
          outcome?: string | null
          redirect_uri?: string
          return_to?: string
          state_hash?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "instagram_oauth_states_instance_id_fkey"
            columns: ["instance_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_instances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "instagram_oauth_states_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      instance_secrets: {
        Row: {
          created_at: string
          instance_id: string
          tenant_id: string
          updated_at: string
          vault_secret_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          instance_id: string
          tenant_id: string
          updated_at?: string
          vault_secret_id: string
        }
        Update: {
          created_at?: string
          instance_id?: string
          tenant_id?: string
          updated_at?: string
          vault_secret_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "instance_secrets_instance_id_fkey"
            columns: ["instance_id"]
            isOneToOne: true
            referencedRelation: "whatsapp_instances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "instance_secrets_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      job_queue: {
        Row: {
          completed_at: string | null
          created_at: string
          current_attempts: number
          error_message: string | null
          failed_at: string | null
          id: string
          job_data: NonNullable<Json>
          job_type: string
          max_attempts: number
          priority: number
          scheduled_at: string
          started_at: string | null
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          current_attempts?: number
          error_message?: string | null
          failed_at?: string | null
          id?: string
          job_data?: NonNullable<Json>
          job_type: string
          max_attempts?: number
          priority?: number
          scheduled_at?: string
          started_at?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          current_attempts?: number
          error_message?: string | null
          failed_at?: string | null
          id?: string
          job_data?: NonNullable<Json>
          job_type?: string
          max_attempts?: number
          priority?: number
          scheduled_at?: string
          started_at?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_queue_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_novo_pendente: {
        Row: {
          contact_id: string
          criado_em: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          contact_id: string
          criado_em?: string
          tenant_id: string
        }
        Update: {
          contact_id?: string
          criado_em?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_novo_pendente_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: true
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_sources: {
        Row: {
          created_at: string
          id: string
          is_active: boolean | null
          name: string
          parameters: Json | null
          tenant_id: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean | null
          name: string
          parameters?: Json | null
          tenant_id: string
          type: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean | null
          name?: string
          parameters?: Json | null
          tenant_id?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_sources_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_tracking: {
        Row: {
          browser: string | null
          city: string | null
          contact_id: string | null
          conversion_date: string | null
          conversion_value: number | null
          converted: boolean | null
          country: string | null
          created_at: string | null
          device_type: string | null
          id: string
          ip_address: unknown
          landing_page: string | null
          os: string | null
          referrer_url: string | null
          session_id: string | null
          tenant_id: string
          traffic_source_id: string | null
          user_agent: string | null
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
        }
        ComputedFields: never
        Insert: {
          browser?: string | null
          city?: string | null
          contact_id?: string | null
          conversion_date?: string | null
          conversion_value?: number | null
          converted?: boolean | null
          country?: string | null
          created_at?: string | null
          device_type?: string | null
          id?: string
          ip_address?: unknown
          landing_page?: string | null
          os?: string | null
          referrer_url?: string | null
          session_id?: string | null
          tenant_id: string
          traffic_source_id?: string | null
          user_agent?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Update: {
          browser?: string | null
          city?: string | null
          contact_id?: string | null
          conversion_date?: string | null
          conversion_value?: number | null
          converted?: boolean | null
          country?: string | null
          created_at?: string | null
          device_type?: string | null
          id?: string
          ip_address?: unknown
          landing_page?: string | null
          os?: string | null
          referrer_url?: string | null
          session_id?: string | null
          tenant_id?: string
          traffic_source_id?: string | null
          user_agent?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lead_tracking_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_tracking_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_tracking_traffic_source_id_fkey"
            columns: ["traffic_source_id"]
            isOneToOne: false
            referencedRelation: "traffic_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      limites_da_plataforma: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          cadastro_por_dia: number
          cadastro_por_hora: number
          id: boolean
          teste_contatos_campanha: number
          teste_lojas: number
          teste_mensagens_dia: number
          teste_numeros: number
          teste_numeros_qr: number
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          cadastro_por_dia?: number
          cadastro_por_hora?: number
          id?: boolean
          teste_contatos_campanha?: number
          teste_lojas?: number
          teste_mensagens_dia?: number
          teste_numeros?: number
          teste_numeros_qr?: number
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          cadastro_por_dia?: number
          cadastro_por_hora?: number
          id?: boolean
          teste_contatos_campanha?: number
          teste_lojas?: number
          teste_mensagens_dia?: number
          teste_numeros?: number
          teste_numeros_qr?: number
        }
        Relationships: []
      }
      mass_message_campaigns: {
        Row: {
          audience_config: Json | null
          audience_type: string | null
          business_hours_end: string | null
          business_hours_start: string | null
          cancelled_at: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          daily_send_limit: number | null
          delay_between_messages: number | null
          delivered_count: number
          description: string | null
          enable_message_randomization: boolean | null
          failed_count: number | null
          id: string
          is_template: boolean
          max_delay_seconds: number | null
          media_caption: string | null
          media_url: string | null
          message_template: string
          message_templates: Json | null
          message_type: string | null
          min_delay_seconds: number | null
          name: string
          paused_at: string | null
          read_count: number
          replied_count: number
          require_opt_in: boolean
          respect_business_hours: boolean | null
          scheduled_at: string | null
          sent_count: number | null
          started_at: string | null
          status: string | null
          target_stages: string[] | null
          target_tags: string[] | null
          template_language: string | null
          template_name: string | null
          template_params: Json | null
          tenant_id: string
          timezone: string | null
          total_recipients: number | null
          updated_at: string
          whatsapp_instance_id: string
        }
        ComputedFields: never
        Insert: {
          audience_config?: Json | null
          audience_type?: string | null
          business_hours_end?: string | null
          business_hours_start?: string | null
          cancelled_at?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          daily_send_limit?: number | null
          delay_between_messages?: number | null
          delivered_count?: number
          description?: string | null
          enable_message_randomization?: boolean | null
          failed_count?: number | null
          id?: string
          is_template?: boolean
          max_delay_seconds?: number | null
          media_caption?: string | null
          media_url?: string | null
          message_template: string
          message_templates?: Json | null
          message_type?: string | null
          min_delay_seconds?: number | null
          name: string
          paused_at?: string | null
          read_count?: number
          replied_count?: number
          require_opt_in?: boolean
          respect_business_hours?: boolean | null
          scheduled_at?: string | null
          sent_count?: number | null
          started_at?: string | null
          status?: string | null
          target_stages?: string[] | null
          target_tags?: string[] | null
          template_language?: string | null
          template_name?: string | null
          template_params?: Json | null
          tenant_id: string
          timezone?: string | null
          total_recipients?: number | null
          updated_at?: string
          whatsapp_instance_id: string
        }
        Update: {
          audience_config?: Json | null
          audience_type?: string | null
          business_hours_end?: string | null
          business_hours_start?: string | null
          cancelled_at?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          daily_send_limit?: number | null
          delay_between_messages?: number | null
          delivered_count?: number
          description?: string | null
          enable_message_randomization?: boolean | null
          failed_count?: number | null
          id?: string
          is_template?: boolean
          max_delay_seconds?: number | null
          media_caption?: string | null
          media_url?: string | null
          message_template?: string
          message_templates?: Json | null
          message_type?: string | null
          min_delay_seconds?: number | null
          name?: string
          paused_at?: string | null
          read_count?: number
          replied_count?: number
          require_opt_in?: boolean
          respect_business_hours?: boolean | null
          scheduled_at?: string | null
          sent_count?: number | null
          started_at?: string | null
          status?: string | null
          target_stages?: string[] | null
          target_tags?: string[] | null
          template_language?: string | null
          template_name?: string | null
          template_params?: Json | null
          tenant_id?: string
          timezone?: string | null
          total_recipients?: number | null
          updated_at?: string
          whatsapp_instance_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mass_message_campaigns_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mass_message_campaigns_whatsapp_instance_id_fkey"
            columns: ["whatsapp_instance_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      mensagens_ignoradas: {
        Row: {
          bsuid: string | null
          criada_em: string
          detalhe: string | null
          enviada: boolean | null
          evento: string
          id: string
          id_da_mensagem: string | null
          message_id: string | null
          motivo: string
          ocorrida_em: string | null
          provedor: string
          resolvida_em: string | null
          situacao: string
          tenant_id: string | null
          tentar_depois_de: string | null
          tentativas: number
          tipo_da_mensagem: string | null
          tipo_do_endereco: string | null
          whatsapp_instance_id: string | null
        }
        Insert: {
          bsuid?: string | null
          criada_em?: string
          detalhe?: string | null
          enviada?: boolean | null
          evento: string
          id?: string
          id_da_mensagem?: string | null
          message_id?: string | null
          motivo: string
          ocorrida_em?: string | null
          provedor: string
          resolvida_em?: string | null
          situacao?: string
          tenant_id?: string | null
          tentar_depois_de?: string | null
          tentativas?: number
          tipo_da_mensagem?: string | null
          tipo_do_endereco?: string | null
          whatsapp_instance_id?: string | null
        }
        Update: {
          bsuid?: string | null
          criada_em?: string
          detalhe?: string | null
          enviada?: boolean | null
          evento?: string
          id?: string
          id_da_mensagem?: string | null
          message_id?: string | null
          motivo?: string
          ocorrida_em?: string | null
          provedor?: string
          resolvida_em?: string | null
          situacao?: string
          tenant_id?: string | null
          tentar_depois_de?: string | null
          tentativas?: number
          tipo_da_mensagem?: string | null
          tipo_do_endereco?: string | null
          whatsapp_instance_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mensagens_ignoradas_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mensagens_ignoradas_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mensagens_ignoradas_whatsapp_instance_id_fkey"
            columns: ["whatsapp_instance_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          ad_referral: Json | null
          campaign_id: string | null
          channel: string
          contact_id: string
          content: string | null
          conversation_id: string | null
          created_at: string
          direction: string
          error_code: string | null
          error_message: string | null
          evolution_message_id: string | null
          id: string
          is_from_bot: boolean | null
          media_url: string | null
          message_type: string
          metadata: Json | null
          sender_profile_id: string | null
          source: string | null
          status: string | null
          tenant_id: string
          whatsapp_instance_id: string
        }
        ComputedFields: never
        Insert: {
          ad_referral?: Json | null
          campaign_id?: string | null
          channel?: string
          contact_id: string
          content?: string | null
          conversation_id?: string | null
          created_at?: string
          direction: string
          error_code?: string | null
          error_message?: string | null
          evolution_message_id?: string | null
          id?: string
          is_from_bot?: boolean | null
          media_url?: string | null
          message_type: string
          metadata?: Json | null
          sender_profile_id?: string | null
          source?: string | null
          status?: string | null
          tenant_id: string
          whatsapp_instance_id: string
        }
        Update: {
          ad_referral?: Json | null
          campaign_id?: string | null
          channel?: string
          contact_id?: string
          content?: string | null
          conversation_id?: string | null
          created_at?: string
          direction?: string
          error_code?: string | null
          error_message?: string | null
          evolution_message_id?: string | null
          id?: string
          is_from_bot?: boolean | null
          media_url?: string | null
          message_type?: string
          metadata?: Json | null
          sender_profile_id?: string | null
          source?: string | null
          status?: string | null
          tenant_id?: string
          whatsapp_instance_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_campaign_id_fk"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "mass_message_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_profile_id_fkey"
            columns: ["sender_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_whatsapp_instance_id_fkey"
            columns: ["whatsapp_instance_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      metrics_cache: {
        Row: {
          created_at: string | null
          expires_at: string
          filters: Json | null
          id: string
          metric_key: string
          metric_value: NonNullable<Json>
          tenant_id: string
          time_range: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          expires_at: string
          filters?: Json | null
          id?: string
          metric_key: string
          metric_value?: NonNullable<Json>
          tenant_id: string
          time_range?: string | null
        }
        Update: {
          created_at?: string | null
          expires_at?: string
          filters?: Json | null
          id?: string
          metric_key?: string
          metric_value?: NonNullable<Json>
          tenant_id?: string
          time_range?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "metrics_cache_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      module_settings: {
        Row: {
          created_at: string
          description: string | null
          display_name: string
          icon: string | null
          id: string
          is_enabled: boolean
          module_name: string
          route_path: string
          sort_order: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          display_name: string
          icon?: string | null
          id?: string
          is_enabled?: boolean
          module_name: string
          route_path: string
          sort_order?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          display_name?: string
          icon?: string | null
          id?: string
          is_enabled?: boolean
          module_name?: string
          route_path?: string
          sort_order?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      nfse_alertas: {
        Row: {
          chave: string
          criado_em: string
          titulo: string
        }
        ComputedFields: never
        Insert: {
          chave: string
          criado_em?: string
          titulo: string
        }
        Update: {
          chave?: string
          criado_em?: string
          titulo?: string
        }
        Relationships: []
      }
      nfse_config: {
        Row: {
          ambiente_ativo: string
          atualizado_em: string
          certificado_valido_ate: string | null
          diario_rodado_em: string | null
          emissao_producao_liberada: boolean
          id: boolean
          p_tot_trib_sn: number
          prefeitura_emissor_nacional: boolean | null
          prefeitura_lida_em: string | null
          prefeitura_producao_emissor_nacional: boolean | null
          prefeitura_producao_lida_em: string | null
          prefeitura_producao_situacao_rfb: number | null
        }
        ComputedFields: never
        Insert: {
          ambiente_ativo?: string
          atualizado_em?: string
          certificado_valido_ate?: string | null
          diario_rodado_em?: string | null
          emissao_producao_liberada?: boolean
          id?: boolean
          p_tot_trib_sn?: number
          prefeitura_emissor_nacional?: boolean | null
          prefeitura_lida_em?: string | null
          prefeitura_producao_emissor_nacional?: boolean | null
          prefeitura_producao_lida_em?: string | null
          prefeitura_producao_situacao_rfb?: number | null
        }
        Update: {
          ambiente_ativo?: string
          atualizado_em?: string
          certificado_valido_ate?: string | null
          diario_rodado_em?: string | null
          emissao_producao_liberada?: boolean
          id?: boolean
          p_tot_trib_sn?: number
          prefeitura_emissor_nacional?: boolean | null
          prefeitura_lida_em?: string | null
          prefeitura_producao_emissor_nacional?: boolean | null
          prefeitura_producao_lida_em?: string | null
          prefeitura_producao_situacao_rfb?: number | null
        }
        Relationships: []
      }
      nfse_config_historico: {
        Row: {
          alterado_em: string
          alterado_por: string | null
          alterado_por_nome: string | null
          campo: string
          id: number
          valor_anterior: string | null
          valor_novo: string | null
        }
        ComputedFields: never
        Insert: {
          alterado_em?: string
          alterado_por?: string | null
          alterado_por_nome?: string | null
          campo: string
          id?: never
          valor_anterior?: string | null
          valor_novo?: string | null
        }
        Update: {
          alterado_em?: string
          alterado_por?: string | null
          alterado_por_nome?: string | null
          campo?: string
          id?: never
          valor_anterior?: string | null
          valor_novo?: string | null
        }
        Relationships: []
      }
      notas_fiscais: {
        Row: {
          alertas_sefin: Json | null
          ambiente: string
          cancelada_em: string | null
          charge_id: string
          chave_acesso: string | null
          created_at: string
          descricao: string | null
          email_enviado_em: string | null
          email_resend_id: string | null
          email_tentativas: number
          emitida_em: string | null
          evento_cancelamento_path: string | null
          id: string
          id_dps: string | null
          leiaute_dps: string | null
          leiaute_trocado_em: string | null
          numero_dps: number
          numero_nfse: string | null
          pdf_path: string | null
          proxima_tentativa_em: string | null
          serie: string
          status: string
          tenant_id: string | null
          tentativas: number
          travada_ate: string | null
          ultimo_erro_codigo: string | null
          ultimo_erro_mensagem: string | null
          updated_at: string
          valor_centavos: number | null
          verificar_antes_de_reenviar: boolean
          xml_path: string | null
        }
        ComputedFields: never
        Insert: {
          alertas_sefin?: Json | null
          ambiente: string
          cancelada_em?: string | null
          charge_id: string
          chave_acesso?: string | null
          created_at?: string
          descricao?: string | null
          email_enviado_em?: string | null
          email_resend_id?: string | null
          email_tentativas?: number
          emitida_em?: string | null
          evento_cancelamento_path?: string | null
          id?: string
          id_dps?: string | null
          leiaute_dps?: string | null
          leiaute_trocado_em?: string | null
          numero_dps: number
          numero_nfse?: string | null
          pdf_path?: string | null
          proxima_tentativa_em?: string | null
          serie?: string
          status?: string
          tenant_id?: string | null
          tentativas?: number
          travada_ate?: string | null
          ultimo_erro_codigo?: string | null
          ultimo_erro_mensagem?: string | null
          updated_at?: string
          valor_centavos?: number | null
          verificar_antes_de_reenviar?: boolean
          xml_path?: string | null
        }
        Update: {
          alertas_sefin?: Json | null
          ambiente?: string
          cancelada_em?: string | null
          charge_id?: string
          chave_acesso?: string | null
          created_at?: string
          descricao?: string | null
          email_enviado_em?: string | null
          email_resend_id?: string | null
          email_tentativas?: number
          emitida_em?: string | null
          evento_cancelamento_path?: string | null
          id?: string
          id_dps?: string | null
          leiaute_dps?: string | null
          leiaute_trocado_em?: string | null
          numero_dps?: number
          numero_nfse?: string | null
          pdf_path?: string | null
          proxima_tentativa_em?: string | null
          serie?: string
          status?: string
          tenant_id?: string | null
          tentativas?: number
          travada_ate?: string | null
          ultimo_erro_codigo?: string | null
          ultimo_erro_mensagem?: string | null
          updated_at?: string
          valor_centavos?: number | null
          verificar_antes_de_reenviar?: boolean
          xml_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notas_fiscais_charge_id_fkey"
            columns: ["charge_id"]
            isOneToOne: false
            referencedRelation: "billing_charges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notas_fiscais_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          action_label: string | null
          action_url: string | null
          created_at: string
          id: string
          is_read: boolean
          message: string
          metadata: Json | null
          tenant_id: string | null
          title: string
          type: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action_label?: string | null
          action_url?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          message: string
          metadata?: Json | null
          tenant_id?: string | null
          title: string
          type?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          action_label?: string | null
          action_url?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          message?: string
          metadata?: Json | null
          tenant_id?: string | null
          title?: string
          type?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      performance_history: {
        Row: {
          additional_data: Json | null
          id: string
          metric_type: string
          service_name: string
          timestamp: string | null
          unit: string | null
          value: number
        }
        ComputedFields: never
        Insert: {
          additional_data?: Json | null
          id?: string
          metric_type: string
          service_name: string
          timestamp?: string | null
          unit?: string | null
          value: number
        }
        Update: {
          additional_data?: Json | null
          id?: string
          metric_type?: string
          service_name?: string
          timestamp?: string | null
          unit?: string | null
          value?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          affiliate_id: string | null
          avatar_url: string | null
          bio: string | null
          capabilities: Json | null
          created_at: string
          first_name: string | null
          id: string
          invite_intent_active: boolean | null
          is_active: boolean | null
          last_login_at: string | null
          last_name: string | null
          login_count: number
          notification_prefs: Json | null
          parent_id: string | null
          permissions: Json | null
          phone: string | null
          role: Database["public"]["Enums"]["user_role"] | null
          status: string
          tenant_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          affiliate_id?: string | null
          avatar_url?: string | null
          bio?: string | null
          capabilities?: Json | null
          created_at?: string
          first_name?: string | null
          id?: string
          invite_intent_active?: boolean | null
          is_active?: boolean | null
          last_login_at?: string | null
          last_name?: string | null
          login_count?: number
          notification_prefs?: Json | null
          parent_id?: string | null
          permissions?: Json | null
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"] | null
          status?: string
          tenant_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          affiliate_id?: string | null
          avatar_url?: string | null
          bio?: string | null
          capabilities?: Json | null
          created_at?: string
          first_name?: string | null
          id?: string
          invite_intent_active?: boolean | null
          is_active?: boolean | null
          last_login_at?: string | null
          last_name?: string | null
          login_count?: number
          notification_prefs?: Json | null
          parent_id?: string | null
          permissions?: Json | null
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"] | null
          status?: string
          tenant_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_affiliate_id_fkey"
            columns: ["affiliate_id"]
            isOneToOne: false
            referencedRelation: "affiliates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      quick_replies: {
        Row: {
          content: string
          created_at: string
          created_by: string | null
          created_by_name: string | null
          id: string
          name: string
          tenant_id: string
          updated_at: string
          updated_by: string | null
          updated_by_name: string | null
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          name: string
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
          updated_by_name?: string | null
        }
        Update: {
          content?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          name?: string
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
          updated_by_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quick_replies_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quick_replies_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quick_replies_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limits: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          key: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          key: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          key?: string
        }
        Relationships: []
      }
      report_data: {
        Row: {
          data: NonNullable<Json>
          expires_at: string | null
          generated_at: string | null
          id: string
          metadata: Json | null
          name: string
          status: string | null
          template_id: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          data?: NonNullable<Json>
          expires_at?: string | null
          generated_at?: string | null
          id?: string
          metadata?: Json | null
          name: string
          status?: string | null
          template_id?: string | null
          tenant_id: string
        }
        Update: {
          data?: NonNullable<Json>
          expires_at?: string | null
          generated_at?: string | null
          id?: string
          metadata?: Json | null
          name?: string
          status?: string | null
          template_id?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_data_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "report_statistics"
            referencedColumns: ["template_id"]
          },
          {
            foreignKeyName: "report_data_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "report_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_data_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      report_executions: {
        Row: {
          error_message: string | null
          executed_at: string | null
          executed_by: string | null
          execution_time: number | null
          id: string
          parameters: Json | null
          status: string | null
          template_id: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          error_message?: string | null
          executed_at?: string | null
          executed_by?: string | null
          execution_time?: number | null
          id?: string
          parameters?: Json | null
          status?: string | null
          template_id?: string | null
          tenant_id: string
        }
        Update: {
          error_message?: string | null
          executed_at?: string | null
          executed_by?: string | null
          execution_time?: number | null
          id?: string
          parameters?: Json | null
          status?: string | null
          template_id?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_executions_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "report_statistics"
            referencedColumns: ["template_id"]
          },
          {
            foreignKeyName: "report_executions_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "report_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_executions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      report_schedules: {
        Row: {
          created_at: string | null
          created_by: string | null
          cron_expression: string
          id: string
          is_active: boolean | null
          last_run: string | null
          name: string
          next_run: string | null
          parameters: Json | null
          recipients: Json | null
          template_id: string | null
          tenant_id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          cron_expression: string
          id?: string
          is_active?: boolean | null
          last_run?: string | null
          name: string
          next_run?: string | null
          parameters?: Json | null
          recipients?: Json | null
          template_id?: string | null
          tenant_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          cron_expression?: string
          id?: string
          is_active?: boolean | null
          last_run?: string | null
          name?: string
          next_run?: string | null
          parameters?: Json | null
          recipients?: Json | null
          template_id?: string | null
          tenant_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "report_schedules_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "report_statistics"
            referencedColumns: ["template_id"]
          },
          {
            foreignKeyName: "report_schedules_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "report_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_schedules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      report_templates: {
        Row: {
          category: string | null
          config: NonNullable<Json>
          created_at: string | null
          created_by: string | null
          description: string | null
          id: string
          is_public: boolean | null
          name: string
          tenant_id: string
          type: string | null
          updated_at: string | null
          usage_count: number | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          config?: NonNullable<Json>
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          id?: string
          is_public?: boolean | null
          name: string
          tenant_id: string
          type?: string | null
          updated_at?: string | null
          usage_count?: number | null
        }
        Update: {
          category?: string | null
          config?: NonNullable<Json>
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          id?: string
          is_public?: boolean | null
          name?: string
          tenant_id?: string
          type?: string | null
          updated_at?: string | null
          usage_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "report_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          company_id: string
          created_at: string | null
          created_by: string | null
          description: string | null
          id: string
          name: string
          query: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          id?: string
          name: string
          query: string
          updated_at?: string | null
        }
        Update: {
          company_id?: string
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
          query?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reports_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      service_status: {
        Row: {
          dependencies: Json | null
          description: string | null
          endpoint_url: string | null
          error_count: number | null
          health_data: Json | null
          id: string
          last_check: string | null
          response_time: number | null
          service_name: string
          status: string | null
          uptime: number | null
          version: string | null
        }
        ComputedFields: never
        Insert: {
          dependencies?: Json | null
          description?: string | null
          endpoint_url?: string | null
          error_count?: number | null
          health_data?: Json | null
          id?: string
          last_check?: string | null
          response_time?: number | null
          service_name: string
          status?: string | null
          uptime?: number | null
          version?: string | null
        }
        Update: {
          dependencies?: Json | null
          description?: string | null
          endpoint_url?: string | null
          error_count?: number | null
          health_data?: Json | null
          id?: string
          last_check?: string | null
          response_time?: number | null
          service_name?: string
          status?: string | null
          uptime?: number | null
          version?: string | null
        }
        Relationships: []
      }
      signup_requests: {
        Row: {
          cleaned_at: string | null
          company_name: string
          created_at: string
          email: string
          failure_code: string | null
          failure_detail: string | null
          first_name: string
          id: string
          last_name: string
          phone: string
          privacy_version: string
          status: string
          tenant_id: string | null
          terms_accepted_at: string
          terms_version: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          cleaned_at?: string | null
          company_name: string
          created_at?: string
          email: string
          failure_code?: string | null
          failure_detail?: string | null
          first_name: string
          id?: string
          last_name: string
          phone: string
          privacy_version: string
          status?: string
          tenant_id?: string | null
          terms_accepted_at?: string
          terms_version: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          cleaned_at?: string | null
          company_name?: string
          created_at?: string
          email?: string
          failure_code?: string | null
          failure_detail?: string | null
          first_name?: string
          id?: string
          last_name?: string
          phone?: string
          privacy_version?: string
          status?: string
          tenant_id?: string | null
          terms_accepted_at?: string
          terms_version?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "signup_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      store_attendant_seat_events: {
        Row: {
          account_id: string | null
          actor_user_id: string | null
          created_at: string
          extra_antes: number
          extra_depois: number
          id: string
          incluidos: number
          note: string | null
          store_id: string
          usados: number
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          actor_user_id?: string | null
          created_at?: string
          extra_antes: number
          extra_depois: number
          id?: string
          incluidos: number
          note?: string | null
          store_id: string
          usados: number
        }
        Update: {
          account_id?: string | null
          actor_user_id?: string | null
          created_at?: string
          extra_antes?: number
          extra_depois?: number
          id?: string
          incluidos?: number
          note?: string | null
          store_id?: string
          usados?: number
        }
        Relationships: [
          {
            foreignKeyName: "store_attendant_seat_events_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      stripe_config: {
        Row: {
          connect_client_id: string | null
          created_at: string
          environment: string | null
          id: string
          is_active: boolean
          publishable_key: string
          secret_key: string
          tenant_id: string | null
          updated_at: string
          webhook_secret: string | null
        }
        ComputedFields: never
        Insert: {
          connect_client_id?: string | null
          created_at?: string
          environment?: string | null
          id?: string
          is_active?: boolean
          publishable_key: string
          secret_key: string
          tenant_id?: string | null
          updated_at?: string
          webhook_secret?: string | null
        }
        Update: {
          connect_client_id?: string | null
          created_at?: string
          environment?: string | null
          id?: string
          is_active?: boolean
          publishable_key?: string
          secret_key?: string
          tenant_id?: string | null
          updated_at?: string
          webhook_secret?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stripe_config_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      stripe_transactions: {
        Row: {
          affiliate_id: string | null
          amount: number
          commission_amount: number | null
          commission_paid: boolean | null
          created_at: string | null
          currency: string
          description: string | null
          id: string
          metadata: Json | null
          net_amount: number | null
          payment_method: string | null
          processed_at: string | null
          status: string
          stripe_charge_id: string | null
          stripe_customer_id: string | null
          stripe_fee: number | null
          stripe_payment_intent_id: string | null
          tenant_id: string
          updated_at: string | null
          webhook_event_id: string | null
        }
        ComputedFields: never
        Insert: {
          affiliate_id?: string | null
          amount: number
          commission_amount?: number | null
          commission_paid?: boolean | null
          created_at?: string | null
          currency?: string
          description?: string | null
          id?: string
          metadata?: Json | null
          net_amount?: number | null
          payment_method?: string | null
          processed_at?: string | null
          status: string
          stripe_charge_id?: string | null
          stripe_customer_id?: string | null
          stripe_fee?: number | null
          stripe_payment_intent_id?: string | null
          tenant_id: string
          updated_at?: string | null
          webhook_event_id?: string | null
        }
        Update: {
          affiliate_id?: string | null
          amount?: number
          commission_amount?: number | null
          commission_paid?: boolean | null
          created_at?: string | null
          currency?: string
          description?: string | null
          id?: string
          metadata?: Json | null
          net_amount?: number | null
          payment_method?: string | null
          processed_at?: string | null
          status?: string
          stripe_charge_id?: string | null
          stripe_customer_id?: string | null
          stripe_fee?: number | null
          stripe_payment_intent_id?: string | null
          tenant_id?: string
          updated_at?: string | null
          webhook_event_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stripe_transactions_affiliate_id_fkey"
            columns: ["affiliate_id"]
            isOneToOne: false
            referencedRelation: "affiliates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stripe_transactions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      stripe_webhook_logs: {
        Row: {
          created_at: string
          error_message: string | null
          event_type: string
          id: string
          payload: NonNullable<Json>
          processed: boolean
          processed_at: string | null
          stripe_event_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          event_type: string
          id?: string
          payload: NonNullable<Json>
          processed?: boolean
          processed_at?: string | null
          stripe_event_id: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          event_type?: string
          id?: string
          payload?: NonNullable<Json>
          processed?: boolean
          processed_at?: string | null
          stripe_event_id?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          amount: number | null
          cancel_at_period_end: boolean | null
          created_at: string | null
          currency: string | null
          current_period_end: string | null
          current_period_start: string | null
          id: string
          plan_name: string
          profile_id: string
          status: string
          stripe_customer_id: string | null
          stripe_price_id: string | null
          stripe_product_id: string | null
          stripe_subscription_id: string | null
          tenant_id: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          cancel_at_period_end?: boolean | null
          created_at?: string | null
          currency?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          plan_name?: string
          profile_id: string
          status?: string
          stripe_customer_id?: string | null
          stripe_price_id?: string | null
          stripe_product_id?: string | null
          stripe_subscription_id?: string | null
          tenant_id?: string | null
          updated_at?: string | null
        }
        Update: {
          amount?: number | null
          cancel_at_period_end?: boolean | null
          created_at?: string | null
          currency?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          plan_name?: string
          profile_id?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_price_id?: string | null
          stripe_product_id?: string | null
          stripe_subscription_id?: string | null
          tenant_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      system_alerts: {
        Row: {
          acknowledged_at: string | null
          acknowledged_by: string | null
          alert_type: string
          current_value: number | null
          escalated: boolean | null
          escalated_at: string | null
          id: string
          message: string
          metadata: Json | null
          metric_name: string | null
          resolved_at: string | null
          resolved_by: string | null
          service_name: string | null
          severity: string
          status: string | null
          threshold_value: number | null
          title: string
          triggered_at: string | null
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          alert_type: string
          current_value?: number | null
          escalated?: boolean | null
          escalated_at?: string | null
          id?: string
          message: string
          metadata?: Json | null
          metric_name?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          service_name?: string | null
          severity: string
          status?: string | null
          threshold_value?: number | null
          title: string
          triggered_at?: string | null
        }
        Update: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          alert_type?: string
          current_value?: number | null
          escalated?: boolean | null
          escalated_at?: string | null
          id?: string
          message?: string
          metadata?: Json | null
          metric_name?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          service_name?: string | null
          severity?: string
          status?: string | null
          threshold_value?: number | null
          title?: string
          triggered_at?: string | null
        }
        Relationships: []
      }
      system_logs: {
        Row: {
          component: string | null
          id: string
          level: string | null
          message: string
          metadata: Json | null
          request_id: string | null
          service_name: string | null
          session_id: string | null
          stack_trace: string | null
          timestamp: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          component?: string | null
          id?: string
          level?: string | null
          message: string
          metadata?: Json | null
          request_id?: string | null
          service_name?: string | null
          session_id?: string | null
          stack_trace?: string | null
          timestamp?: string | null
          user_id?: string | null
        }
        Update: {
          component?: string | null
          id?: string
          level?: string | null
          message?: string
          metadata?: Json | null
          request_id?: string | null
          service_name?: string | null
          session_id?: string | null
          stack_trace?: string | null
          timestamp?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      system_metrics: {
        Row: {
          description: string | null
          dimensions: Json | null
          id: string
          metric_name: string
          metric_value: number
          recorded_at: string | null
          service_name: string | null
          status: string | null
          threshold_value: number | null
          unit: string | null
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          dimensions?: Json | null
          id?: string
          metric_name: string
          metric_value: number
          recorded_at?: string | null
          service_name?: string | null
          status?: string | null
          threshold_value?: number | null
          unit?: string | null
        }
        Update: {
          description?: string | null
          dimensions?: Json | null
          id?: string
          metric_name?: string
          metric_value?: number
          recorded_at?: string | null
          service_name?: string | null
          status?: string | null
          threshold_value?: number | null
          unit?: string | null
        }
        Relationships: []
      }
      system_modules: {
        Row: {
          created_at: string | null
          description: string | null
          display_name: string
          icon: string | null
          id: string
          is_active: boolean | null
          is_essential: boolean | null
          name: string
          route: string
          sort_order: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          display_name: string
          icon?: string | null
          id?: string
          is_active?: boolean | null
          is_essential?: boolean | null
          name: string
          route: string
          sort_order?: number | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          display_name?: string
          icon?: string | null
          id?: string
          is_active?: boolean | null
          is_essential?: boolean | null
          name?: string
          route?: string
          sort_order?: number | null
          updated_at?: string | null
        }
        Relationships: []
      }
      system_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      tags: {
        Row: {
          color: string | null
          created_at: string
          description: string | null
          id: string
          name: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tags_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_access_events: {
        Row: {
          action: string
          actor_user_id: string | null
          created_at: string
          id: string
          note: string | null
          source: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          source: string
          tenant_id: string
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          source?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_access_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_billing_details: {
        Row: {
          cep: string
          city: string
          city_ibge_code: string | null
          complement: string | null
          cpf_cidade_confirmada_em: string | null
          created_at: string
          district: string
          invoice_email: string
          legal_name: string
          nota_parada_pela_cidade: Json | null
          number: string
          person_type: string
          receita_city_ibge_code: string | null
          receita_consultada_em: string | null
          receita_endereco: Json | null
          receita_fonte: string | null
          state: string
          street: string
          tax_id: string
          tenant_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          cep: string
          city: string
          city_ibge_code?: string | null
          complement?: string | null
          cpf_cidade_confirmada_em?: string | null
          created_at?: string
          district: string
          invoice_email: string
          legal_name: string
          nota_parada_pela_cidade?: Json | null
          number: string
          person_type: string
          receita_city_ibge_code?: string | null
          receita_consultada_em?: string | null
          receita_endereco?: Json | null
          receita_fonte?: string | null
          state: string
          street: string
          tax_id: string
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          cep?: string
          city?: string
          city_ibge_code?: string | null
          complement?: string | null
          cpf_cidade_confirmada_em?: string | null
          created_at?: string
          district?: string
          invoice_email?: string
          legal_name?: string
          nota_parada_pela_cidade?: Json | null
          number?: string
          person_type?: string
          receita_city_ibge_code?: string | null
          receita_consultada_em?: string | null
          receita_endereco?: Json | null
          receita_fonte?: string | null
          state?: string
          street?: string
          tax_id?: string
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tenant_billing_details_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_module_settings: {
        Row: {
          activated_at: string | null
          created_at: string | null
          deactivated_at: string | null
          id: string
          is_active: boolean | null
          module_id: string
          tenant_id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          created_at?: string | null
          deactivated_at?: string | null
          id?: string
          is_active?: boolean | null
          module_id: string
          tenant_id: string
          updated_at?: string | null
        }
        Update: {
          activated_at?: string | null
          created_at?: string | null
          deactivated_at?: string | null
          id?: string
          is_active?: boolean | null
          module_id?: string
          tenant_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tenant_module_settings_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "system_modules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_module_settings_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "tenant_active_modules"
            referencedColumns: ["module_id"]
          },
          {
            foreignKeyName: "tenant_module_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          affiliate_code: string | null
          affiliate_id: string | null
          agent_signature_enabled: boolean
          api_addon_ate: string | null
          api_addon_cobrado: boolean
          api_addon_manual: boolean
          api_addon_manual_em: string | null
          api_addon_manual_por: string | null
          atendente_extra_preco_centavos: number | null
          atendente_extra_price_id: string | null
          atendentes_extra: number
          atendentes_extra_cobrados: number | null
          atendentes_incluidos: number
          bug_report_enabled: boolean
          chip_mode: string
          created_at: string
          domain: string | null
          id: string
          kind: string
          manual_access_granted: boolean | null
          manual_access_granted_at: string | null
          manual_access_granted_by: string | null
          max_users: number | null
          max_whatsapp_instances: number | null
          name: string
          parent_tenant_id: string | null
          plan_type: string | null
          settings: Json | null
          slug: string
          status: Database["public"]["Enums"]["tenant_status"] | null
          store_slots_extra: number
          store_slots_included: number
          stripe_customer_id: string | null
          subscription_cancel_at: string | null
          subscription_id: string | null
          subscription_status: string | null
          subscription_will_cancel: boolean
          trial_ends_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          affiliate_code?: string | null
          affiliate_id?: string | null
          agent_signature_enabled?: boolean
          api_addon_ate?: string | null
          api_addon_cobrado?: boolean
          api_addon_manual?: boolean
          api_addon_manual_em?: string | null
          api_addon_manual_por?: string | null
          atendente_extra_preco_centavos?: number | null
          atendente_extra_price_id?: string | null
          atendentes_extra?: number
          atendentes_extra_cobrados?: number | null
          atendentes_incluidos?: number
          bug_report_enabled?: boolean
          chip_mode?: string
          created_at?: string
          domain?: string | null
          id?: string
          kind?: string
          manual_access_granted?: boolean | null
          manual_access_granted_at?: string | null
          manual_access_granted_by?: string | null
          max_users?: number | null
          max_whatsapp_instances?: number | null
          name: string
          parent_tenant_id?: string | null
          plan_type?: string | null
          settings?: Json | null
          slug: string
          status?: Database["public"]["Enums"]["tenant_status"] | null
          store_slots_extra?: number
          store_slots_included?: number
          stripe_customer_id?: string | null
          subscription_cancel_at?: string | null
          subscription_id?: string | null
          subscription_status?: string | null
          subscription_will_cancel?: boolean
          trial_ends_at?: string | null
          updated_at?: string
        }
        Update: {
          affiliate_code?: string | null
          affiliate_id?: string | null
          agent_signature_enabled?: boolean
          api_addon_ate?: string | null
          api_addon_cobrado?: boolean
          api_addon_manual?: boolean
          api_addon_manual_em?: string | null
          api_addon_manual_por?: string | null
          atendente_extra_preco_centavos?: number | null
          atendente_extra_price_id?: string | null
          atendentes_extra?: number
          atendentes_extra_cobrados?: number | null
          atendentes_incluidos?: number
          bug_report_enabled?: boolean
          chip_mode?: string
          created_at?: string
          domain?: string | null
          id?: string
          kind?: string
          manual_access_granted?: boolean | null
          manual_access_granted_at?: string | null
          manual_access_granted_by?: string | null
          max_users?: number | null
          max_whatsapp_instances?: number | null
          name?: string
          parent_tenant_id?: string | null
          plan_type?: string | null
          settings?: Json | null
          slug?: string
          status?: Database["public"]["Enums"]["tenant_status"] | null
          store_slots_extra?: number
          store_slots_included?: number
          stripe_customer_id?: string | null
          subscription_cancel_at?: string | null
          subscription_id?: string | null
          subscription_status?: string | null
          subscription_will_cancel?: boolean
          trial_ends_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenants_affiliate_id_fkey"
            columns: ["affiliate_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenants_parent_tenant_id_fkey"
            columns: ["parent_tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tracking_events: {
        Row: {
          contact_id: string | null
          event_data: Json | null
          event_type: string
          id: string
          lead_tracking_id: string | null
          page_url: string | null
          tenant_id: string
          timestamp: string | null
        }
        ComputedFields: never
        Insert: {
          contact_id?: string | null
          event_data?: Json | null
          event_type: string
          id?: string
          lead_tracking_id?: string | null
          page_url?: string | null
          tenant_id: string
          timestamp?: string | null
        }
        Update: {
          contact_id?: string | null
          event_data?: Json | null
          event_type?: string
          id?: string
          lead_tracking_id?: string | null
          page_url?: string | null
          tenant_id?: string
          timestamp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tracking_events_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tracking_events_lead_tracking_id_fkey"
            columns: ["lead_tracking_id"]
            isOneToOne: false
            referencedRelation: "lead_tracking"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tracking_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      traffic_sources: {
        Row: {
          created_at: string | null
          id: string
          is_active: boolean | null
          name: string
          tenant_id: string
          type: string
          updated_at: string | null
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          tenant_id: string
          type: string
          updated_at?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          tenant_id?: string
          type?: string
          updated_at?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "traffic_sources_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      usage_limits: {
        Row: {
          created_at: string
          description: string | null
          id: string
          limit_name: string
          limit_value: NonNullable<Json>
          role: Database["public"]["Enums"]["user_role"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          limit_name: string
          limit_value?: NonNullable<Json>
          role: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          limit_name?: string
          limit_value?: NonNullable<Json>
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Relationships: []
      }
      user_activity_log: {
        Row: {
          created_at: string
          event_type: string
          id: string
          ip: unknown
          metadata: Json | null
          profile_id: string
          session_id: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_type: string
          id?: string
          ip?: unknown
          metadata?: Json | null
          profile_id: string
          session_id?: string | null
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          event_type?: string
          id?: string
          ip?: unknown
          metadata?: Json | null
          profile_id?: string
          session_id?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_activity_log_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_onboarding: {
        Row: {
          state: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          state?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          state?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      webhook_configuration_attempts: {
        Row: {
          attempt_number: number
          created_at: string | null
          error_message: string | null
          events: string[]
          id: string
          response_data: Json | null
          success: boolean | null
          webhook_url: string
          whatsapp_instance_id: string
        }
        ComputedFields: never
        Insert: {
          attempt_number: number
          created_at?: string | null
          error_message?: string | null
          events: string[]
          id?: string
          response_data?: Json | null
          success?: boolean | null
          webhook_url: string
          whatsapp_instance_id: string
        }
        Update: {
          attempt_number?: number
          created_at?: string | null
          error_message?: string | null
          events?: string[]
          id?: string
          response_data?: Json | null
          success?: boolean | null
          webhook_url?: string
          whatsapp_instance_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_configuration_attempts_whatsapp_instance_id_fkey"
            columns: ["whatsapp_instance_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_deliveries: {
        Row: {
          attempts: number
          created_at: string
          delivered_at: string | null
          error_message: string | null
          event_type: string
          id: string
          max_attempts: number
          payload: NonNullable<Json>
          response_status: number | null
          scheduled_at: string
          status: string
          tenant_id: string
          teste: boolean
          updated_at: string
          webhook_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          delivered_at?: string | null
          error_message?: string | null
          event_type: string
          id?: string
          max_attempts?: number
          payload?: NonNullable<Json>
          response_status?: number | null
          scheduled_at?: string
          status?: string
          tenant_id: string
          teste?: boolean
          updated_at?: string
          webhook_id: string
        }
        Update: {
          attempts?: number
          created_at?: string
          delivered_at?: string | null
          error_message?: string | null
          event_type?: string
          id?: string
          max_attempts?: number
          payload?: NonNullable<Json>
          response_status?: number | null
          scheduled_at?: string
          status?: string
          tenant_id?: string
          teste?: boolean
          updated_at?: string
          webhook_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_deliveries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "webhook_deliveries_webhook_id_fkey"
            columns: ["webhook_id"]
            isOneToOne: false
            referencedRelation: "webhooks"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_errors: {
        Row: {
          created_at: string
          error_context: Json | null
          error_message: string
          error_stack: string | null
          event_data: Json | null
          event_type: string
          id: string
          instance_name: string
          memory_usage: Json | null
          processing_time_ms: number | null
          retry_count: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_context?: Json | null
          error_message: string
          error_stack?: string | null
          event_data?: Json | null
          event_type: string
          id?: string
          instance_name: string
          memory_usage?: Json | null
          processing_time_ms?: number | null
          retry_count?: number | null
        }
        Update: {
          created_at?: string
          error_context?: Json | null
          error_message?: string
          error_stack?: string | null
          event_data?: Json | null
          event_type?: string
          id?: string
          instance_name?: string
          memory_usage?: Json | null
          processing_time_ms?: number | null
          retry_count?: number | null
        }
        Relationships: []
      }
      webhook_logs: {
        Row: {
          created_at: string
          destination: string | null
          error_message: string | null
          event_data: Json | null
          event_type: string
          http_status: number | null
          id: string
          instance_name: string
          memory_usage: Json | null
          processed_at: string
          processing_time_ms: number | null
          response_body: string | null
          retry_count: number | null
          sender: string | null
          server_url: string | null
          updated_at: string | null
          webhook_url: string | null
          whatsapp_instance_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          destination?: string | null
          error_message?: string | null
          event_data?: Json | null
          event_type: string
          http_status?: number | null
          id?: string
          instance_name: string
          memory_usage?: Json | null
          processed_at?: string
          processing_time_ms?: number | null
          response_body?: string | null
          retry_count?: number | null
          sender?: string | null
          server_url?: string | null
          updated_at?: string | null
          webhook_url?: string | null
          whatsapp_instance_id?: string | null
        }
        Update: {
          created_at?: string
          destination?: string | null
          error_message?: string | null
          event_data?: Json | null
          event_type?: string
          http_status?: number | null
          id?: string
          instance_name?: string
          memory_usage?: Json | null
          processed_at?: string
          processing_time_ms?: number | null
          response_body?: string | null
          retry_count?: number | null
          sender?: string | null
          server_url?: string | null
          updated_at?: string | null
          webhook_url?: string | null
          whatsapp_instance_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "webhook_logs_whatsapp_instance_id_fkey"
            columns: ["whatsapp_instance_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      webhooks: {
        Row: {
          created_at: string
          events: string[]
          id: string
          is_active: boolean
          name: string
          secret: string | null
          tenant_id: string
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          events?: string[]
          id?: string
          is_active?: boolean
          name: string
          secret?: string | null
          tenant_id: string
          updated_at?: string
          url: string
        }
        Update: {
          created_at?: string
          events?: string[]
          id?: string
          is_active?: boolean
          name?: string
          secret?: string | null
          tenant_id?: string
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhooks_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_instance_register_pins: {
        Row: {
          instance_id: string
          pin: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          instance_id: string
          pin: string
          updated_at?: string
        }
        Update: {
          instance_id?: string
          pin?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_instance_register_pins_instance_id_fkey"
            columns: ["instance_id"]
            isOneToOne: true
            referencedRelation: "whatsapp_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_instances: {
        Row: {
          account_review_status: string | null
          assigned_profile_id: string | null
          automation_enabled: boolean | null
          connection_config: Json | null
          created_at: string
          evolution_api_key: string | null
          evolution_api_url: string | null
          health_updated_at: string | null
          id: string
          instance_key: string
          is_active: boolean | null
          is_restricted: boolean
          last_connected_at: string | null
          messaging_limit_tier: string | null
          name: string
          phone_number: string | null
          profile_name: string | null
          profile_picture_url: string | null
          provider: string | null
          qr_code: string | null
          quality_rating: string | null
          registered_at: string | null
          registered_elsewhere: boolean
          restriction_info: Json | null
          status: string | null
          tenant_id: string
          updated_at: string
          webhook_configured: boolean | null
          webhook_events: string[] | null
          webhook_last_configured_at: string | null
          webhook_last_error: string | null
          webhook_retry_count: number | null
          webhook_url: string | null
        }
        ComputedFields: never
        Insert: {
          account_review_status?: string | null
          assigned_profile_id?: string | null
          automation_enabled?: boolean | null
          connection_config?: Json | null
          created_at?: string
          evolution_api_key?: string | null
          evolution_api_url?: string | null
          health_updated_at?: string | null
          id?: string
          instance_key: string
          is_active?: boolean | null
          is_restricted?: boolean
          last_connected_at?: string | null
          messaging_limit_tier?: string | null
          name: string
          phone_number?: string | null
          profile_name?: string | null
          profile_picture_url?: string | null
          provider?: string | null
          qr_code?: string | null
          quality_rating?: string | null
          registered_at?: string | null
          registered_elsewhere?: boolean
          restriction_info?: Json | null
          status?: string | null
          tenant_id: string
          updated_at?: string
          webhook_configured?: boolean | null
          webhook_events?: string[] | null
          webhook_last_configured_at?: string | null
          webhook_last_error?: string | null
          webhook_retry_count?: number | null
          webhook_url?: string | null
        }
        Update: {
          account_review_status?: string | null
          assigned_profile_id?: string | null
          automation_enabled?: boolean | null
          connection_config?: Json | null
          created_at?: string
          evolution_api_key?: string | null
          evolution_api_url?: string | null
          health_updated_at?: string | null
          id?: string
          instance_key?: string
          is_active?: boolean | null
          is_restricted?: boolean
          last_connected_at?: string | null
          messaging_limit_tier?: string | null
          name?: string
          phone_number?: string | null
          profile_name?: string | null
          profile_picture_url?: string | null
          provider?: string | null
          qr_code?: string | null
          quality_rating?: string | null
          registered_at?: string | null
          registered_elsewhere?: boolean
          restriction_info?: Json | null
          status?: string | null
          tenant_id?: string
          updated_at?: string
          webhook_configured?: boolean | null
          webhook_events?: string[] | null
          webhook_last_configured_at?: string | null
          webhook_last_error?: string | null
          webhook_retry_count?: number | null
          webhook_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_instances_assigned_profile_id_fkey"
            columns: ["assigned_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_instances_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_policy_change_log: {
        Row: {
          detected_at: string
          document_key: string
          excerpt: string | null
          http_status: number | null
          id: string
          new_hash: string | null
          new_text: string | null
          old_hash: string | null
          old_text: string | null
          page_updated: string | null
          summary: string | null
        }
        ComputedFields: never
        Insert: {
          detected_at?: string
          document_key: string
          excerpt?: string | null
          http_status?: number | null
          id?: string
          new_hash?: string | null
          new_text?: string | null
          old_hash?: string | null
          old_text?: string | null
          page_updated?: string | null
          summary?: string | null
        }
        Update: {
          detected_at?: string
          document_key?: string
          excerpt?: string | null
          http_status?: number | null
          id?: string
          new_hash?: string | null
          new_text?: string | null
          old_hash?: string | null
          old_text?: string | null
          page_updated?: string | null
          summary?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_policy_change_log_document_key_fkey"
            columns: ["document_key"]
            isOneToOne: false
            referencedRelation: "whatsapp_policy_documents"
            referencedColumns: ["key"]
          },
        ]
      }
      whatsapp_policy_documents: {
        Row: {
          clean_text: string | null
          created_at: string
          is_active: boolean
          key: string
          label: string
          last_changed_at: string | null
          last_checked_at: string | null
          last_error: string | null
          last_hash: string | null
          last_status_code: number | null
          notes: string | null
          page_updated: string | null
          resolved_url: string | null
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          clean_text?: string | null
          created_at?: string
          is_active?: boolean
          key: string
          label: string
          last_changed_at?: string | null
          last_checked_at?: string | null
          last_error?: string | null
          last_hash?: string | null
          last_status_code?: number | null
          notes?: string | null
          page_updated?: string | null
          resolved_url?: string | null
          updated_at?: string
          url: string
        }
        Update: {
          clean_text?: string | null
          created_at?: string
          is_active?: boolean
          key?: string
          label?: string
          last_changed_at?: string | null
          last_checked_at?: string | null
          last_error?: string | null
          last_hash?: string | null
          last_status_code?: number | null
          notes?: string | null
          page_updated?: string | null
          resolved_url?: string | null
          updated_at?: string
          url?: string
        }
        Relationships: []
      }
    }
    Views: {
      active_alerts_summary: {
        Row: {
          alert_count: number | null
          newest_alert: string | null
          oldest_alert: string | null
          severity: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      campaign_performance_daily: {
        Row: {
          avg_order_value: number | null
          conversion_rate: number | null
          conversions: number | null
          date: string | null
          leads: number | null
          revenue: number | null
          tenant_id: string | null
          utm_campaign: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "lead_tracking_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_performance_daily_filtered: {
        Row: {
          avg_order_value: number | null
          conversion_rate: number | null
          conversions: number | null
          date: string | null
          leads: number | null
          revenue: number | null
          tenant_id: string | null
          utm_campaign: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "lead_tracking_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      conversion_funnel_view: {
        Row: {
          count: number | null
          date: string | null
          stage_name: string | null
          stage_order: number | null
          tenant_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "contacts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      current_service_health: {
        Row: {
          data_freshness: string | null
          error_count: number | null
          last_check: string | null
          response_time: number | null
          service_name: string | null
          status: string | null
          uptime: number | null
        }
        ComputedFields: never
        Insert: {
          data_freshness?: never
          error_count?: number | null
          last_check?: string | null
          response_time?: number | null
          service_name?: string | null
          status?: string | null
          uptime?: number | null
        }
        Update: {
          data_freshness?: never
          error_count?: number | null
          last_check?: string | null
          response_time?: number | null
          service_name?: string | null
          status?: string | null
          uptime?: number | null
        }
        Relationships: []
      }
      daily_analytics_view: {
        Row: {
          conversions: number | null
          date: string | null
          leads: number | null
          revenue: number | null
          tenant_id: string | null
          visitors: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "lead_tracking_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      report_performance_daily: {
        Row: {
          date: string | null
          failed_reports: number | null
          success_rate: number | null
          successful_reports: number | null
          tenant_id: string | null
          total_reports: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "report_data_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      report_performance_daily_filtered: {
        Row: {
          date: string | null
          failed_reports: number | null
          success_rate: number | null
          successful_reports: number | null
          tenant_id: string | null
          total_reports: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "report_data_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      report_statistics: {
        Row: {
          avg_execution_time: number | null
          category: string | null
          failed_executions: number | null
          last_execution: string | null
          successful_executions: number | null
          template_id: string | null
          template_name: string | null
          tenant_id: string | null
          total_executions: number | null
          type: string | null
          usage_count: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "report_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      source_performance_view: {
        Row: {
          conversions: number | null
          cost: number | null
          date: string | null
          leads: number | null
          revenue: number | null
          source: string | null
          tenant_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "lead_tracking_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      system_metrics_hourly: {
        Row: {
          avg_value: number | null
          hour: string | null
          max_value: number | null
          metric_name: string | null
          min_value: number | null
          sample_count: number | null
          service_name: string | null
          std_deviation: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      system_metrics_hourly_filtered: {
        Row: {
          avg_value: number | null
          hour: string | null
          max_value: number | null
          metric_name: string | null
          min_value: number | null
          sample_count: number | null
          service_name: string | null
          std_deviation: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      tenant_active_modules: {
        Row: {
          activated_at: string | null
          deactivated_at: string | null
          description: string | null
          display_name: string | null
          icon: string | null
          is_active: boolean | null
          is_essential: boolean | null
          module_id: string | null
          name: string | null
          route: string | null
          sort_order: number | null
          tenant_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "tenant_module_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tracking_metrics_daily: {
        Row: {
          conversion_rate: number | null
          conversions: number | null
          date: string | null
          tenant_id: string | null
          total_leads: number | null
          total_revenue: number | null
          unique_sources: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "lead_tracking_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tracking_metrics_daily_filtered: {
        Row: {
          conversion_rate: number | null
          conversions: number | null
          date: string | null
          tenant_id: string | null
          total_leads: number | null
          total_revenue: number | null
          unique_sources: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "lead_tracking_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tracking_metrics_view: {
        Row: {
          conversions: number | null
          created_at: string | null
          leads: number | null
          revenue: number | null
          tenant_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "lead_tracking_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      v_followups: {
        Row: {
          assigned_to: string | null
          attempts: number | null
          cancelled_at: string | null
          completed_at: string | null
          contact_id: string | null
          created_at: string | null
          created_by_automation: boolean | null
          due_date: string | null
          effective_status: string | null
          error_message: string | null
          id: string | null
          last_sent_at: string | null
          message_body: string | null
          mode: string | null
          notes: string | null
          parent_followup_id: string | null
          priority: string | null
          provider_message_id: string | null
          recurring: boolean | null
          recurring_count: number | null
          recurring_end_date: string | null
          recurring_interval: number | null
          recurring_type: string | null
          scheduled_at: string | null
          sequence_enrollment_id: string | null
          sequence_step_order: number | null
          source: string | null
          status: string | null
          tags: string[] | null
          task: string | null
          template_language: string | null
          template_name: string | null
          template_params: Json | null
          tenant_id: string | null
          type: string | null
          updated_at: string | null
          whatsapp_instance_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          attempts?: number | null
          cancelled_at?: string | null
          completed_at?: string | null
          contact_id?: string | null
          created_at?: string | null
          created_by_automation?: boolean | null
          due_date?: string | null
          effective_status?: never
          error_message?: string | null
          id?: string | null
          last_sent_at?: string | null
          message_body?: string | null
          mode?: string | null
          notes?: string | null
          parent_followup_id?: string | null
          priority?: string | null
          provider_message_id?: string | null
          recurring?: boolean | null
          recurring_count?: number | null
          recurring_end_date?: string | null
          recurring_interval?: number | null
          recurring_type?: string | null
          scheduled_at?: string | null
          sequence_enrollment_id?: string | null
          sequence_step_order?: number | null
          source?: string | null
          status?: string | null
          tags?: string[] | null
          task?: string | null
          template_language?: string | null
          template_name?: string | null
          template_params?: Json | null
          tenant_id?: string | null
          type?: string | null
          updated_at?: string | null
          whatsapp_instance_id?: string | null
        }
        Update: {
          assigned_to?: string | null
          attempts?: number | null
          cancelled_at?: string | null
          completed_at?: string | null
          contact_id?: string | null
          created_at?: string | null
          created_by_automation?: boolean | null
          due_date?: string | null
          effective_status?: never
          error_message?: string | null
          id?: string | null
          last_sent_at?: string | null
          message_body?: string | null
          mode?: string | null
          notes?: string | null
          parent_followup_id?: string | null
          priority?: string | null
          provider_message_id?: string | null
          recurring?: boolean | null
          recurring_count?: number | null
          recurring_end_date?: string | null
          recurring_interval?: number | null
          recurring_type?: string | null
          scheduled_at?: string | null
          sequence_enrollment_id?: string | null
          sequence_step_order?: number | null
          source?: string | null
          status?: string | null
          tags?: string[] | null
          task?: string | null
          template_language?: string | null
          template_name?: string | null
          template_params?: Json | null
          tenant_id?: string | null
          type?: string | null
          updated_at?: string | null
          whatsapp_instance_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "individual_followups_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "individual_followups_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "individual_followups_parent_followup_id_fkey"
            columns: ["parent_followup_id"]
            isOneToOne: false
            referencedRelation: "individual_followups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "individual_followups_parent_followup_id_fkey"
            columns: ["parent_followup_id"]
            isOneToOne: false
            referencedRelation: "v_followups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "individual_followups_sequence_enrollment_fk"
            columns: ["sequence_enrollment_id"]
            isOneToOne: false
            referencedRelation: "followup_sequence_enrollments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "individual_followups_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "individual_followups_whatsapp_instance_id_fkey"
            columns: ["whatsapp_instance_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_instances"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      activate_essential_modules_for_tenant: {
        Args: { tenant_uuid: string }
        Returns: undefined
      }
      admin_users_activity: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_name: string
          conversations_30d: number
          conversations_7d: number
          last_login_ip: string
          last_login_user_agent: string
          last_message_at: string
          last_seen_at: string
          last_sign_in_at: string
          messages_30d: number
          messages_7d: number
          profile_id: string
          tenant_name: string
        }[]
      }
      admin_users_list: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          email: string
          first_name: string
          id: string
          is_active: boolean
          last_name: string
          phone: string
          profile_updated_at: string
          role: Database["public"]["Enums"]["user_role"]
          status: string
          tenant_id: string
        }[]
      }
      agente_ia_a_indexar: {
        Args: { p_agente: string; p_limite: number; p_loja: string }
        Returns: {
          conteudo: string
          id: string
          tem_trechos: boolean
          titulo: string
          versao: string
        }[]
      }
      agente_ia_aprovar_estudo: {
        Args: { p_estudo: string; p_resultado: Json }
        Returns: undefined
      }
      agente_ia_avisar_falha: { Args: { p_codigo: number }; Returns: number }
      agente_ia_avisar_teto: { Args: { p_loja: string }; Returns: number }
      agente_ia_bloqueios: { Args: { p_agente: string }; Returns: string[] }
      agente_ia_buscar: {
        Args: {
          p_agente: string
          p_limite: number
          p_loja: string
          p_texto: string
          p_vetor: string
        }
        Returns: {
          item: string
          nota: number
          ordem: number
          texto: string
          titulo: string
        }[]
      }
      agente_ia_contexto: {
        Args: { p_contato: string; p_instancia: string; p_loja: string }
        Returns: Json
      }
      agente_ia_equipe: {
        Args: { p_agente: string; p_meses: number }
        Returns: {
          cargo: string
          conversas: number
          id: string
          mensagens: number
          nome: string
        }[]
      }
      agente_ia_followup_contexto: {
        Args: { p_inscricao: string }
        Returns: Json
      }
      agente_ia_followup_parar: {
        Args: { p_avisar: boolean; p_inscricao: string; p_motivo: string }
        Returns: boolean
      }
      agente_ia_inscrever: {
        Args: { p_agente: string; p_conversa: string; p_instancia: string }
        Returns: string
      }
      agente_ia_ligar: {
        Args: { p_agente: string; p_ligado: boolean }
        Returns: boolean
      }
      agente_ia_marcar_aviso_de_parada: {
        Args: { p_conversa: string }
        Returns: boolean
      }
      agente_ia_material: {
        Args: { p_agente: string; p_atendente: string; p_meses: number }
        Returns: Json
      }
      agente_ia_passar: {
        Args: {
          p_agente: string
          p_conversa: string
          p_frase: string
          p_motivo: string
          p_resumo: string
        }
        Returns: number
      }
      agente_ia_pausar: {
        Args: { p_conversa: string; p_pausar: boolean }
        Returns: boolean
      }
      agente_ia_registrar_gasto: {
        Args: {
          p_agente: string
          p_conversa: string
          p_entrada: number
          p_fonte?: string
          p_loja: string
          p_modelo: string
          p_modelo_pedido?: string
          p_saida: number
          p_tipo: string
          p_usd: number
        }
        Returns: number
      }
      agente_ia_reservar: {
        Args: { p_agente: string; p_conversa: string; p_mensagem: string }
        Returns: boolean
      }
      agente_ia_sem_acento: { Args: { p_texto: string }; Returns: string }
      agente_ia_site_comecar: {
        Args: { p_agente: string; p_endereco: string; p_pessoa: string }
        Returns: Json
      }
      agente_ia_site_gravar: {
        Args: {
          p_agente: string
          p_aviso: string
          p_inicio: string
          p_paginas: Json
        }
        Returns: number
      }
      agente_ia_situacao: { Args: { p_agente: string }; Returns: Json }
      agente_ia_sugerir: {
        Args: {
          p_agente: string
          p_conversa: string
          p_mensagem: string
          p_texto: string
          p_tipo: string
        }
        Returns: string
      }
      agente_ia_trechos_gravar: {
        Args: {
          p_item: string
          p_modelo: string
          p_trechos: Json
          p_versao: string
        }
        Returns: number
      }
      agente_ia_tudo_que_sabe: { Args: { p_agente: string }; Returns: string }
      agente_ia_usa_busca: { Args: { p_agente: string }; Returns: boolean }
      agentes_ia_admin_gastos: {
        Args: { p_mes: string }
        Returns: {
          chamadas: number
          cobranca: string
          cobranca_motivo: string
          conta: string
          conta_id: string
          custo_centavos: number
          gasto: string
          loja: string
          loja_id: string
          tokens_entrada: number
          tokens_saida: number
        }[]
      }
      agentes_ia_admin_ler: { Args: Record<PropertyKey, never>; Returns: Json }
      agentes_ia_admin_salvar_conta: {
        Args: { p_complemento: boolean; p_conta: string; p_gasto: string }
        Returns: undefined
      }
      agentes_ia_admin_salvar_loja: {
        Args: { p_liberada: boolean; p_loja: string; p_teto_centavos: number }
        Returns: undefined
      }
      agentes_ia_admin_salvar_plataforma: {
        Args: { p_dados: Json }
        Returns: undefined
      }
      agentes_ia_alcance: {
        Args: { p_escrita: boolean; p_tenant: string }
        Returns: boolean
      }
      agentes_ia_complemento_estado: {
        Args: { p_conta: string }
        Returns: {
          ate: string
          ativo: boolean
          motivo: string
        }[]
      }
      agentes_ia_complemento_sincronizar: {
        Args: { p_cobrado: boolean; p_conta: string }
        Returns: undefined
      }
      agentes_ia_conta_da_loja: { Args: { p_loja: string }; Returns: string }
      agentes_ia_gasto_do_mes: { Args: { p_loja: string }; Returns: number }
      agentes_ia_inicio_do_mes: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      agentes_ia_liberado: { Args: { p_tenant: string }; Returns: boolean }
      agentes_ia_meu_complemento: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      agentes_ia_uso_fechar: { Args: Record<PropertyKey, never>; Returns: number }
      agentes_ia_uso_pago: {
        Args: { p_fatura: string; p_ids: string[] }
        Returns: number
      }
      agentes_ia_uso_pendentes: {
        Args: Record<PropertyKey, never>
        Returns: {
          assinatura: string
          conta: string
          conta_id: string
          dono: string
          dono_id: string
          id: string
          loja: string
          mes: string
          tentativas: number
          valor_centavos: number
        }[]
      }
      alerta_falha_webhook_stripe: {
        Args: { p_evento?: string; p_tipo: string }
        Returns: boolean
      }
      api_addon_estado: {
        Args: { p_conta: string }
        Returns: {
          ate: string
          ativo: boolean
          motivo: string
        }[]
      }
      api_addon_liberar_manual: {
        Args: { p_conta: string; p_ligar: boolean }
        Returns: undefined
      }
      api_chave_criar: {
        Args: {
          p_aceite_versao: string
          p_escopos: string[]
          p_lojas: string[]
          p_nome: string
          p_validade_dias: number
        }
        Returns: {
          chave: string
          expira_em: string
          id: string
          prefixo: string
        }[]
      }
      api_chave_revogar: { Args: { p_id: string }; Returns: undefined }
      api_chave_usar: {
        Args: { p_hash: string; p_ip: string }
        Returns: {
          chave_id: string
          conta_id: string
          detalhe: string
          dono_user_id: string
          escopos: string[]
          lojas: string[]
          restante_dia: number
          restante_minuto: number
          resultado: string
        }[]
      }
      api_chaves_listar: {
        Args: { p_conta?: string }
        Returns: {
          criada_em: string
          dono_nome: string
          escopos: string[]
          estado: string
          expira_em: string
          id: string
          lojas: string[]
          nome: string
          prefixo: string
          revogada_em: string
          ultimo_uso_em: string
          ultimo_uso_ip: string
        }[]
      }
      api_escopo_da_conta: { Args: { p_conta: string }; Returns: string[] }
      api_limite_tomar: {
        Args: { p_chave: string; p_conta: string }
        Returns: {
          motivo: string
          permitido: boolean
          restante_dia: number
          restante_minuto: number
        }[]
      }
      api_limpeza: { Args: Record<PropertyKey, never>; Returns: undefined }
      api_v1_contatos: {
        Args: {
          p_apos_id: string
          p_apos_ts: string
          p_atualizado_desde: string
          p_busca: string
          p_etapa: string
          p_etiqueta: string
          p_limite: number
          p_lojas: string[]
        }
        Returns: {
          atualizado_em: string
          canal: string
          criado_em: string
          email: string
          etapa_id: string
          etapa_nome: string
          etiquetas: string[]
          id: string
          loja_id: string
          nome: string
          telefone: string
          ultima_interacao_em: string
          usuario: string
        }[]
      }
      api_v1_conversas: {
        Args: {
          p_apos_id: string
          p_apos_ts: string
          p_arquivada: boolean
          p_ate: string
          p_atendente: string
          p_com_texto: boolean
          p_desde: string
          p_limite: number
          p_lojas: string[]
        }
        Returns: {
          arquivada: boolean
          atendente_id: string
          atendente_nome: string
          canal: string
          contato_id: string
          contato_nome: string
          criada_em: string
          id: string
          loja_id: string
          nao_lidas: number
          ultima_mensagem_direcao: string
          ultima_mensagem_em: string
          ultima_mensagem_texto: string
          ultima_mensagem_tipo: string
        }[]
      }
      api_v1_equipe: {
        Args: { p_lojas: string[] }
        Returns: {
          ativo: boolean
          cargo: string
          id: string
          loja_id: string
          nome: string
        }[]
      }
      api_v1_funil: {
        Args: { p_lojas: string[] }
        Returns: {
          contatos: number
          etapa_id: string
          final: boolean
          loja_id: string
          nome: string
          ordem: number
        }[]
      }
      api_v1_lojas: {
        Args: { p_lojas: string[] }
        Returns: {
          id: string
          nome: string
          tipo: string
        }[]
      }
      api_v1_mensagens: {
        Args: {
          p_apos_id: string
          p_apos_ts: string
          p_ate: string
          p_conversa: string
          p_desde: string
          p_limite: number
          p_lojas: string[]
        }
        Returns: {
          autor_id: string
          conversa_id: string
          criada_em: string
          direcao: string
          enviada_por_bot: boolean
          id: string
          loja_id: string
          status: string
          tem_midia: boolean
          texto: string
          tipo: string
        }[]
      }
      api_v1_metricas: {
        Args: { p_ate: string; p_desde: string; p_lojas: string[] }
        Returns: {
          aguardando_humano: number
          conversas: number
          conversas_com_bot: number
          duracao_mediana_min: number
          loja_id: string
          mensagens_mediana: number
          primeira_resposta_bot_mediana_min: number
          primeira_resposta_humana_mediana_min: number
          sem_resposta_humana: number
        }[]
      }
      api_v1_midia: {
        Args: { p_ids: string[]; p_lojas: string[] }
        Returns: {
          direction: string
          evolution_message_id: string
          id: string
          media_url: string
          tenant_id: string
        }[]
      }
      aviso_legal_atual: {
        Args: Record<PropertyKey, never>
        Returns: {
          chave: string
          vale_desde: string
        }[]
      }
      fechar_aviso_legal: { Args: { p_aviso: string }; Returns: undefined }
      aviso_de_espera_pendentes: {
        Args: { p_now?: string }
        Returns: {
          contact_id: string
          conversation_id: string
          phone: string
          tenant_id: string
          whatsapp_instance_id: string
        }[]
      }
      boleto_recusas_painel: {
        Args: Record<PropertyKey, never>
        Returns: {
          campo: string | null
          classe: string
          codigo: string | null
          codigo_recusa: string | null
          conta: string | null
          conta_id: string
          created_at: string
          id: string
          mensagem: string | null
          momento: string
          parametro: string | null
          pedido: string | null
          status_http: number | null
          stripe_invoice_id: string | null
          tipo: string | null
        }[]
      }
      boletos_painel: {
        Args: Record<PropertyKey, never>
        Returns: {
          assinatura_atual: boolean
          bloqueado: boolean
          bloqueia_em: string | null
          boleto_pdf: string | null
          boleto_url: string | null
          boleto_vence_em: string | null
          conta: string | null
          conta_id: string
          created_at: string
          em_atraso: boolean
          fatura_url: string | null
          geracoes: number
          pago_em: string | null
          primeira: boolean
          situacao: string
          stripe_invoice_id: string
          subscription_status: string | null
          valor_centavos: number
          vence_em: string
        }[]
      }
      business_minutes_between: {
        Args: { p_from: string; p_settings: Json; p_to: string }
        Returns: number
      }
      calculate_affiliate_commission: {
        Args: {
          p_affiliate_id: string
          p_base_amount: number
          p_billing_period_end?: string
          p_billing_period_start?: string
          p_calculation_type: string
        }
        Returns: string
      }
      can_manage_profile: { Args: { target_id: string }; Returns: boolean }
      chatbot_sem_conversa_humana: {
        Args: { p_contact_id: string; p_tenant_id: string }
        Returns: boolean
      }
      cleanup_expired_cache: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_monitoring_data: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_old_system_metrics: {
        Args: { days_to_keep?: number }
        Returns: number
      }
      cleanup_public_signups: { Args: { p_now?: string }; Returns: Json }
      complete_job: {
        Args: { p_error_message?: string; p_job_id: string; p_success: boolean }
        Returns: boolean
      }
      conta_acesso: {
        Args: { p_tenant_id: string }
        Returns: {
          source: string
          unlocked: boolean
        }[]
      }
      conta_de_cobranca: { Args: { p_tenant_id: string }; Returns: string }
      conta_em_teste: { Args: { p_tenant_id: string }; Returns: boolean }
      contact_has_conversation: {
        Args: { p_contact_id: string }
        Returns: boolean
      }
      contact_link_candidates: {
        Args: { p_contact_id: string; p_search: string }
        Returns: {
          avatar_url: string
          channel: string
          contact_id: string
          name: string
          phone: string
          username: string
        }[]
      }
      contact_link_create: {
        Args: {
          p_choices?: Json
          p_instagram_contact_id: string
          p_whatsapp_contact_id: string
        }
        Returns: Json
      }
      contact_link_reachable: {
        Args: { p_contact_id: string }
        Returns: boolean
      }
      contact_link_remove: { Args: { p_contact_id: string }; Returns: Json }
      contact_links_list: {
        Args: { p_tenant_id: string }
        Returns: {
          can_unlink: boolean
          instagram_contact_id: string
          link_id: string
          linked_at: string
          linked_by: string
          linked_by_name: string
          whatsapp_contact_id: string
        }[]
      }
      conversation_assignment_events_list: {
        Args: {
          p_from?: string
          p_limit?: number
          p_tenant_id: string
          p_to?: string
        }
        Returns: {
          by_profile_id: string
          contact_id: string
          conversation_id: string
          created_at: string
          from_profile_id: string
          id: number
          kind: string
          to_profile_id: string
        }[]
      }
      conversation_rotation_get: {
        Args: { p_tenant_id: string }
        Returns: {
          avatar_url: string
          first_name: string
          last_name: string
          percent: number
          profile_id: string
          role: string
        }[]
      }
      conversation_transfer_allowed: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      conversation_visibility_level: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      conversation_visible_to_caller: {
        Args: { p_conversation_id: string }
        Returns: boolean
      }
      cpf_cnpj_valido: {
        Args: { p_documento: string; p_tipo: string }
        Returns: boolean
      }
      create_instagram_instance: {
        Args: {
          p_ig_account_id: string
          p_ig_username: string
          p_name: string
          p_tenant_id: string
          p_token: string
          p_token_issued_at?: string
        }
        Returns: Json
      }
      cron_worker_kick: { Args: { p_function: string }; Returns: number }
      cron_worker_secret: { Args: Record<PropertyKey, never>; Returns: string }
      current_capability_role: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      current_profile_id: { Args: Record<PropertyKey, never>; Returns: string }
      current_user_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["user_role"]
      }
      definir_limites_da_plataforma: {
        Args: { p_limites: Json }
        Returns: {
          atualizado_em: string
          atualizado_por: string | null
          cadastro_por_dia: number
          cadastro_por_hora: number
          id: boolean
          teste_contatos_campanha: number
          teste_lojas: number
          teste_mensagens_dia: number
          teste_numeros: number
          teste_numeros_qr: number
        }
        SetofOptions: {
          from: "*"
          to: "limites_da_plataforma"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      delete_whatsapp_instance: {
        Args: { p_instance_id: string }
        Returns: Json
      }
      dequeue_next_job:
        | {
            Args: Record<PropertyKey, never>
            Returns: {
              company_id: string
              id: string
              job_data: Json
              job_type: string
              scheduled_at: string
            }[]
          }
        | {
            Args: { p_job_types?: string[] }
            Returns: {
              current_attempts: number
              id: string
              job_data: Json
              job_type: string
              tenant_id: string
            }[]
          }
      descendant_profile_ids: { Args: { root_id: string }; Returns: string[] }
      documento_hash: { Args: { p_documento: string }; Returns: string }
      documento_teve_teste: { Args: { p_tenant_id: string }; Returns: boolean }
      emails_dos_superadmins: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      emit_webhook_event: {
        Args: { p_event_type: string; p_payload: Json; p_tenant_id: string }
        Returns: undefined
      }
      enqueue_job:
        | {
            Args: {
              p_company_id: string
              p_job_data: Json
              p_job_type: string
              p_scheduled_at?: string
            }
            Returns: string
          }
        | {
            Args: {
              p_job_data?: Json
              p_job_type: string
              p_priority?: number
              p_scheduled_at?: string
              p_tenant_id: string
            }
            Returns: string
          }
      evaluate_alert_rules: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      exigir_conta_com_acesso: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      exigir_limite_do_teste: {
        Args: { p_quantidade?: number; p_recurso: string; p_tenant_id: string }
        Returns: undefined
      }
      finalize_completed_campaigns: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      fire_automation_trigger: {
        Args: {
          p_contact_id: string
          p_data?: Json
          p_tenant_id: string
          p_type: string
        }
        Returns: undefined
      }
      flip_overdue_followups: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      funnel_criar_etapas_padrao: {
        Args: { p_tenant_id: string }
        Returns: number
      }
      gerente_child_store_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      get_admin_users_data: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_url: string
          created_at: string
          email: string
          first_name: string
          id: string
          is_active: boolean
          last_name: string
          phone: string
          plan_type: string
          role: string
          tenant_id: string
          tenant_name: string
          updated_at: string
          user_id: string
        }[]
      }
      get_auth_users_for_admin: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          email: string
          email_confirmed_at: string
          id: string
          last_sign_in_at: string
        }[]
      }
      get_current_user_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["user_role"]
      }
      get_current_user_tenant_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_database_performance_metrics: {
        Args: Record<PropertyKey, never>
        Returns: {
          description: string
          metric_name: string
          metric_unit: string
          metric_value: number
        }[]
      }
      get_delivery_log: {
        Args: { p_company_id: string }
        Returns: {
          contact_name: string
          message_content: string
          phone: string
          sent_at: string
          status: string
        }[]
      }
      get_followup_stats: { Args: { p_tenant_id: string }; Returns: Json }
      get_instance_meta_token: {
        Args: { p_instance_id: string }
        Returns: string
      }
      get_instance_provider_credentials: {
        Args: { p_instance_id: string }
        Returns: Json
      }
      get_materialized_view_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          is_populated: boolean
          last_refresh: string
          row_count: number
          size_bytes: number
          view_name: string
        }[]
      }
      get_my_child_tenant_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      get_stripe_transaction_stats: {
        Args: {
          p_end_date?: string
          p_start_date?: string
          p_tenant_id: string
        }
        Returns: {
          avg_transaction_amount: number
          failed_transactions: number
          pending_transactions: number
          successful_transactions: number
          total_amount: number
          total_commission: number
          total_fees: number
          total_net_amount: number
          total_transactions: number
        }[]
      }
      handle_evolution_webhook: {
        Args: { event_data: Json; event_type: string; instance_name: string }
        Returns: undefined
      }
      handle_new_message:
        | {
            Args: { p_instance_name: string; p_message_data: Json }
            Returns: string
          }
        | { Args: { payload: Json }; Returns: undefined }
      has_capability: { Args: { p_capability: string }; Returns: boolean }
      increment_campaign_sent_count: {
        Args: { p_campaign_id: string }
        Returns: undefined
      }
      inicio_do_dia_brasilia: { Args: { p_agora?: string }; Returns: string }
      instagram_connect_access: {
        Args: { p_tenant_id: string }
        Returns: string
      }
      instagram_connect_act_as: { Args: { p_user_id: string }; Returns: string }
      instagram_connect_begin: {
        Args: {
          p_instance_id: string
          p_redirect_uri: string
          p_return_to: string
          p_tenant_id: string
        }
        Returns: Json
      }
      instagram_connect_bounce: { Args: { p_state: string }; Returns: string }
      instagram_connect_check: {
        Args: { p_ig_account_id: string; p_state_id: string; p_user_id: string }
        Returns: Json
      }
      instagram_connect_claim: {
        Args: { p_state: string; p_user_id: string }
        Returns: Json
      }
      instagram_connect_commit: {
        Args: {
          p_expires_in: number
          p_ig_account_id: string
          p_state_id: string
          p_token: string
          p_user_id: string
          p_username: string
        }
        Returns: Json
      }
      instagram_connect_enabled: {
        Args: { p_tenant_id: string }
        Returns: boolean
      }
      instagram_connect_refuse: {
        Args: { p_detail?: string; p_reason: string }
        Returns: Json
      }
      instagram_connect_restore: {
        Args: { p_prev: string }
        Returns: undefined
      }
      instagram_connection_alert_sweep: {
        Args: { p_instance_id?: string; p_now?: string }
        Returns: Json
      }
      instagram_contact_profile_claim: {
        Args: { p_contact_ids: string[]; p_now?: string }
        Returns: {
          contact_id: string
          igsid: string
          instance_id: string
          token_issued_at: string
        }[]
      }
      instagram_contact_profile_record: {
        Args: {
          p_contact_id: string
          p_name: string
          p_now?: string
          p_status: string
          p_username: string
        }
        Returns: string
      }
      instagram_echo_mark_read: {
        Args: { p_conversation_id: string; p_echo_meta_ts: string }
        Returns: string
      }
      instagram_parse_ts: { Args: { p_value: string }; Returns: string }
      instagram_reply_window: { Args: { p_contact_id: string }; Returns: Json }
      instagram_token_renewal_cron_secret: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      instagram_token_renewal_kick: {
        Args: {
          p_dry_run?: boolean
          p_ignore_window?: boolean
          p_instance_id?: string
        }
        Returns: number
      }
      instagram_token_renewal_record_failure: {
        Args: {
          p_expected_issued_at: string
          p_instance_id: string
          p_kind: string
          p_message: string
          p_meta_code: number
          p_now?: string
          p_reason: string
        }
        Returns: Json
      }
      instagram_token_renewal_record_success: {
        Args: {
          p_expected_issued_at: string
          p_expires_in: number
          p_instance_id: string
          p_now?: string
          p_token: string
        }
        Returns: Json
      }
      instance_outbound_today: {
        Args: { p_instance_id: string }
        Returns: number
      }
      is_account_manager_safe: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_agencia: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_agencia_safe: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_atendente: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_atendente_safe: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_enterprise_safe: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_gerente: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_gerente_safe: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_gestor: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_gestor_safe: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_loja: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_loja_safe: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_my_descendant: { Args: { target_id: string }; Returns: boolean }
      is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_super_admin_safe: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_tenant_in_my_descendants: {
        Args: { target_tenant_id: string }
        Returns: boolean
      }
      is_user_in_my_tenant: { Args: { target_id: string }; Returns: boolean }
      is_within_service_window: {
        Args: { p_instance_id: string; p_phone: string }
        Returns: boolean
      }
      lead_novo_corpo: {
        Args: {
          p_lead_id: string
          p_loja: string
          p_mensagem: string
          p_nome: string
          p_quando: string
          p_telefone: string
        }
        Returns: Json
      }
      lead_novo_do_contato: {
        Args: { p_contact_id: string; p_mensagem: string }
        Returns: Json
      }
      loja_attendant_metrics: {
        Args: { p_tenant_id: string }
        Returns: {
          first_name: string
          is_parent_account: boolean
          last_name: string
          n_assumed: number
          n_automatic: number
          n_held: number
          n_no_human_reply: number
          n_rule_transfers_received: number
          n_rule_transfers_suffered: number
          n_transferred: number
          n_waiting: number
          profile_id: string
          reason: string
          role: string
        }[]
      }
      loja_com_nome: { Args: { p_nome: string }; Returns: string }
      loja_contact_last_message: {
        Args: {
          p_contact_id?: string
          p_direction?: string
          p_tenant_id: string
        }
        Returns: {
          contact_id: string
          last_at: string
        }[]
      }
      loja_conversation_counts: {
        Args: {
          p_bucket?: string
          p_from?: string
          p_tenant_id: string
          p_to?: string
          p_tz?: string
        }
        Returns: {
          bucket: string
          is_archived: boolean
          n: number
          n_unread: number
        }[]
      }
      loja_conversation_metrics: {
        Args: { p_from?: string; p_tenant_id: string; p_to?: string }
        Returns: {
          median_duration_minutes: number
          median_first_bot_minutes: number
          median_first_human_minutes: number
          median_messages: number
          n_bot_touched: number
          n_conversations: number
          n_first_bot: number
          n_first_human: number
          n_no_human_reply: number
          n_waiting_human: number
          n_waiting_human_unowned: number
        }[]
      }
      loja_ineligible_owners: {
        Args: { p_tenant_id: string }
        Returns: {
          first_name: string
          last_name: string
          n_conversations: number
          profile_id: string
          reason: string
        }[]
      }
      loja_message_counts: {
        Args: {
          p_bucket?: string
          p_from?: string
          p_tenant_id: string
          p_to?: string
          p_tz?: string
        }
        Returns: {
          bucket: string
          direction: string
          is_from_bot: boolean
          last_at: string
          n: number
          whatsapp_instance_id: string
        }[]
      }
      loja_response_rule_preview: {
        Args: {
          p_business_hours?: Json
          p_days?: number
          p_minutes: number
          p_tenant_id: string
        }
        Returns: {
          breached: number
          never_replied: number
          turns: number
        }[]
      }
      loja_response_time: {
        Args: {
          p_bucket?: string
          p_from?: string
          p_tenant_id: string
          p_to?: string
          p_tz?: string
        }
        Returns: {
          avg_minutes: number
          bucket: string
          n: number
        }[]
      }
      loja_stats_scope_ok: {
        Args: { p_allow_super: boolean; p_tenant_id: string }
        Returns: boolean
      }
      maintenance_state: {
        Args: Record<PropertyKey, never>
        Returns: {
          active: boolean
          ends_at: string
          reason: string
          scheduled: boolean
          server_now: string
          starts_at: string
        }[]
      }
      mark_all_notifications_as_read: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      mark_notification_as_read: {
        Args: { notification_id: string }
        Returns: undefined
      }
      mensagem_limite_do_teste: {
        Args: { p_limite: number; p_quantidade: number; p_recurso: string }
        Returns: string
      }
      mensagens_ignoradas_limpeza: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      mensagens_ignoradas_pegar: {
        Args: { p_instancia: string; p_limite?: number }
        Returns: {
          bsuid: string | null
          criada_em: string
          detalhe: string | null
          enviada: boolean | null
          evento: string
          id: string
          id_da_mensagem: string | null
          message_id: string | null
          motivo: string
          ocorrida_em: string | null
          provedor: string
          resolvida_em: string | null
          situacao: string
          tenant_id: string | null
          tentar_depois_de: string | null
          tentativas: number
          tipo_da_mensagem: string | null
          tipo_do_endereco: string | null
          whatsapp_instance_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "mensagens_ignoradas"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      mensagens_ignoradas_resumo: {
        Args: { p_dias?: number }
        Returns: {
          motivo: string
          provedor: string
          situacao: string
          total: number
          ultima: string
        }[]
      }
      meta_signup_check: {
        Args: { p_phone_number_id: string; p_tenant_id: string }
        Returns: Json
      }
      meta_signup_commit: {
        Args: {
          p_graph_api_version: string
          p_name: string
          p_phone_number: string
          p_phone_number_id: string
          p_profile_name: string
          p_tenant_id: string
          p_token: string
          p_waba_id: string
        }
        Returns: Json
      }
      nfse_definir_emissao_producao: {
        Args: { p_liberada: boolean }
        Returns: boolean
      }
      nfse_definir_p_tot_trib_sn: { Args: { p_valor: number }; Returns: number }
      nfse_reservar_numero: {
        Args: { p_ambiente: string; p_charge: string }
        Returns: {
          alertas_sefin: Json | null
          ambiente: string
          cancelada_em: string | null
          charge_id: string
          chave_acesso: string | null
          created_at: string
          descricao: string | null
          email_enviado_em: string | null
          email_resend_id: string | null
          email_tentativas: number
          emitida_em: string | null
          evento_cancelamento_path: string | null
          id: string
          id_dps: string | null
          leiaute_dps: string | null
          leiaute_trocado_em: string | null
          numero_dps: number
          numero_nfse: string | null
          pdf_path: string | null
          proxima_tentativa_em: string | null
          serie: string
          status: string
          tenant_id: string | null
          tentativas: number
          travada_ate: string | null
          ultimo_erro_codigo: string | null
          ultimo_erro_mensagem: string | null
          updated_at: string
          valor_centavos: number | null
          verificar_antes_de_reenviar: boolean
          xml_path: string | null
        }
        SetofOptions: {
          from: "*"
          to: "notas_fiscais"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      normalize_ad_referral: {
        Args: { p_referral: Json }
        Returns: {
          ctwa_clid: string
          display_name: string
          source_id: string
          source_type: string
          source_url: string
          traffic_type: string
          utm_medium: string
          utm_source: string
        }[]
      }
      notify_overdue_followups: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      onboarding_checklist: { Args: { p_tenant_id: string }; Returns: Json }
      process_chatbot_variables: {
        Args: {
          p_contact_id: string
          p_incoming_message?: string
          p_message_template: string
        }
        Returns: string
      }
      process_flow_step: {
        Args: {
          chatbot_id_arg: string
          contact_id_arg: string
          message_content_arg: string
        }
        Returns: undefined
      }
      process_incoming_message: {
        Args: {
          p_evolution_message_id?: string
          p_message_content: string
          p_phone: string
          p_whatsapp_instance_id: string
        }
        Returns: Json
      }
      process_instagram_message: {
        Args: {
          p_ig_account_id: string
          p_is_echo: boolean
          p_meta_ts?: string
          p_mid: string
          p_recipient_id: string
          p_sender_id: string
          p_text: string
        }
        Returns: Json
      }
      promote_scheduled_campaigns: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      public_signup_failed: {
        Args: { p_code: string; p_detail: string; p_lead_id: string }
        Returns: undefined
      }
      public_signup_invited: {
        Args: { p_lead_id: string; p_user_id: string }
        Returns: undefined
      }
      public_signup_registrar: {
        Args: {
          p_company_name: string
          p_email: string
          p_first_name: string
          p_last_name: string
          p_phone: string
          p_privacy_version: string
          p_terms_version: string
        }
        Returns: string
      }
      public_signup_start: {
        Args: { p_lead_id: string; p_slug: string }
        Returns: {
          conta_id: string
          resultado: string
        }[]
      }
      purge_access_logs: { Args: { p_batch?: number }; Returns: Json }
      rastreamento_resumo: {
        Args: {
          p_ate: string
          p_de: string
          p_tenant: string
          p_todas_lojas?: boolean
        }
        Returns: Json
      }
      receber_mensagem_whatsapp: {
        Args: {
          p_evolution_message_id?: string
          p_message_content: string
          p_nome?: string
          p_phone: string
          p_whatsapp_instance_id: string
        }
        Returns: Json
      }
      recompute_campaign_metrics: {
        Args: { p_campaign_id: string }
        Returns: undefined
      }
      reconcile_instagram_send: {
        Args: { p_message_id: string; p_mid: string }
        Returns: Json
      }
      record_auth_email_failure_from_browser: {
        Args: { p_reason: string; p_source: string }
        Returns: undefined
      }
      reenviar_entrega: { Args: { p_entrega: string }; Returns: Json }
      refresh_all_materialized_views: {
        Args: Record<PropertyKey, never>
        Returns: {
          error_message: string
          success: boolean
          view_name: string
        }[]
      }
      refresh_materialized_view: {
        Args: { view_name: string }
        Returns: boolean
      }
      refresh_monitoring_views: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      refresh_tracking_views: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      registrar_documento_do_teste: {
        Args: { p_conta: string }
        Returns: undefined
      }
      rename_store: {
        Args: { p_name: string; p_store_id: string }
        Returns: Json
      }
      renomear_numero: {
        Args: { p_instance_id: string; p_nome: string }
        Returns: string
      }
      resolve_contact_by_channel: {
        Args: {
          p_channel: string
          p_external_id: string
          p_first_message: string
          p_instance_id: string
          p_phone: string
          p_tenant_id: string
        }
        Returns: string
      }
      response_rule_admin_user_ids: {
        Args: { p_tenant_id: string }
        Returns: string[]
      }
      response_rule_settings: {
        Args: { p_tenant_id: string }
        Returns: Record<string, unknown>[]
      }
      response_rule_sweep: { Args: { p_now?: string }; Returns: number }
      response_rule_transfer: {
        Args: { p_conversation_id: string; p_now?: string }
        Returns: string
      }
      response_rule_turn_start: {
        Args: { p_conversation_id: string }
        Returns: string
      }
      rotation_admin_scope_ok: {
        Args: { p_tenant_id: string }
        Returns: boolean
      }
      rotation_assign_conversation: {
        Args: { p_conversation_id: string }
        Returns: string
      }
      rotation_bot_pending: {
        Args: {
          p_contact_id: string
          p_conversation_id: string
          p_instance_id: string
          p_message_id: string
          p_tenant_id: string
        }
        Returns: boolean
      }
      rotation_eligible_profile_ids: {
        Args: { p_tenant_id: string }
        Returns: string[]
      }
      rotation_pick: { Args: { p_tenant_id: string }; Returns: string }
      rotation_pick_excluding: {
        Args: { p_exclude: string; p_tenant_id: string }
        Returns: string
      }
      rotation_rebalance: { Args: { p_tenant_id: string }; Returns: boolean }
      rotation_settings: {
        Args: { p_tenant_id: string }
        Returns: Record<string, unknown>[]
      }
      rotation_sweep_after_bot: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      schedule_campaign_messages: {
        Args: { p_campaign_id: string }
        Returns: number
      }
      schedule_follow_up_message: {
        Args: {
          p_contact_id: string
          p_delay_hours: number
          p_sequence_id: string
          p_step_id: string
        }
        Returns: string
      }
      schedule_materialized_view_refresh: {
        Args: { view_name: string }
        Returns: undefined
      }
      seed_default_tags: { Args: { p_tenant_id: string }; Returns: undefined }
      set_campaign_status: {
        Args: { p_action: string; p_campaign_id: string }
        Returns: string
      }
      set_contact_opt_out_by_phone: {
        Args: { p_phone: string; p_source?: string; p_tenant: string }
        Returns: number
      }
      set_contact_tags: {
        Args: { p_add?: string[]; p_contact_id: string; p_remove?: string[] }
        Returns: undefined
      }
      set_conversation_rotation: {
        Args: { p_percents: Json; p_tenant_id: string }
        Returns: undefined
      }
      set_instagram_account_active: {
        Args: { p_active: boolean; p_instance_id: string }
        Returns: Json
      }
      set_instance_meta_token: {
        Args: { p_instance_id: string; p_token: string }
        Returns: string
      }
      set_instance_provider_credentials: {
        Args: { p_credentials: Json; p_instance_id: string }
        Returns: string
      }
      set_store_extra_attendants: {
        Args: { p_extra: number; p_note?: string; p_store_id: string }
        Returns: Json
      }
      set_tenant_settings: {
        Args: { p_patch: Json; p_tenant_id: string }
        Returns: Json
      }
      signup_discard_tenant: { Args: { p_tenant_id: string }; Returns: number }
      signup_tenant_is_disposable: {
        Args: { p_tenant_id: string }
        Returns: boolean
      }
      store_attendant_seats: {
        Args: { p_tenant_id?: string }
        Returns: {
          account_id: string
          ativos: number
          extra: number
          incluidos: number
          limite: number
          livres: number
          pendentes: number
          store_id: string
          store_name: string
          usados: number
        }[]
      }
      tenant_access_state: {
        Args: { p_tenant_id: string }
        Returns: {
          source: string
          unlocked: boolean
        }[]
      }
      tenant_team_directory: {
        Args: { p_tenant_id?: string }
        Returns: {
          avatar_url: string
          first_name: string
          id: string
          last_name: string
        }[]
      }
      tenants_sem_envio_com_followup: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      teste_gratis_disponivel: {
        Args: { p_tenant_id: string }
        Returns: string
      }
      teste_limite: {
        Args: { p_quantidade?: number; p_recurso: string; p_tenant_id: string }
        Returns: Json
      }
      update_affiliate_totals: {
        Args: { p_affiliate_id: string }
        Returns: undefined
      }
      update_followup_sequence: {
        Args: {
          p_description: string
          p_is_active: boolean
          p_name: string
          p_sequence_id: string
          p_steps: Json
          p_stop_on_reply: boolean
        }
        Returns: undefined
      }
      update_message_status: {
        Args: { p_api_message_id: string; p_status: string }
        Returns: boolean
      }
      usuario_em_conta_sem_acesso: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      whatsapp_instance_delete_check: {
        Args: { p_instance_id: string }
        Returns: Json
      }
      whatsapp_instance_delete_preview: {
        Args: { p_instance_id: string }
        Returns: Json
      }
      whatsapp_instance_history_counts: {
        Args: { p_instance_id: string }
        Returns: Json
      }
    }
    Enums: {
      chatbot_node_type:
        | "start"
        | "send_text"
        | "ask_question"
        | "show_options"
        | "condition"
        | "transfer_agent"
        | "end_flow"
        | "set_variable"
        | "update_contact"
        | "move_funnel"
      chatbot_session_status:
        | "active"
        | "completed"
        | "transferred"
        | "abandoned"
      chatbot_trigger_type:
        | "keyword"
        | "first_contact"
        | "out_of_hours"
        | "no_agent_reply"
        | "funnel_stage"
        | "no_recent_human"
      tenant_status: "active" | "inactive" | "trial" | "suspended" | "past_due"
      user_role:
        | "superadmin"
        | "enterprise"
        | "user"
        | "account_manager"
        | "agencia"
        | "loja"
        | "gerente"
        | "gestor"
        | "atendente"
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
      chatbot_node_type: [
        "start",
        "send_text",
        "ask_question",
        "show_options",
        "condition",
        "transfer_agent",
        "end_flow",
        "set_variable",
        "update_contact",
        "move_funnel",
      ],
      chatbot_session_status: [
        "active",
        "completed",
        "transferred",
        "abandoned",
      ],
      chatbot_trigger_type: [
        "keyword",
        "first_contact",
        "out_of_hours",
        "no_agent_reply",
        "funnel_stage",
        "no_recent_human",
      ],
      tenant_status: ["active", "inactive", "trial", "suspended", "past_due"],
      user_role: [
        "superadmin",
        "enterprise",
        "user",
        "account_manager",
        "agencia",
        "loja",
        "gerente",
        "gestor",
        "atendente",
      ],
    },
  },
} as const
