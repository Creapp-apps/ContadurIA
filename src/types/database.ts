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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      comprobante_items: {
        Row: {
          alicuota_iva: number | null
          cantidad: number | null
          codigo: string | null
          comprobante_id: string
          descripcion: string
          id: string
          importe: number | null
          orden: number
          org_id: string
          precio_unitario: number | null
          unidad: string | null
        }
        ComputedFields: never
        Insert: {
          alicuota_iva?: number | null
          cantidad?: number | null
          codigo?: string | null
          comprobante_id: string
          descripcion: string
          id?: string
          importe?: number | null
          orden?: number
          org_id: string
          precio_unitario?: number | null
          unidad?: string | null
        }
        Update: {
          alicuota_iva?: number | null
          cantidad?: number | null
          codigo?: string | null
          comprobante_id?: string
          descripcion?: string
          id?: string
          importe?: number | null
          orden?: number
          org_id?: string
          precio_unitario?: number | null
          unidad?: string | null
        }
        Relationships: [
          { foreignKeyName: "comprobante_items_comprobante_id_org_id_fkey"; columns: ["comprobante_id", "org_id"]; isOneToOne: false; referencedRelation: "comprobantes"; referencedColumns: ["id", "org_id"] },
        ]
      }
      comprobantes: {
        Row: {
          cae: string | null
          created_at: string
          created_by: string | null
          fecha: string
          fecha_vencimiento: string | null
          id: string
          iva: number | null
          neto: number | null
          numero: number | null
          observaciones: string | null
          org_id: string
          otros: number | null
          pago_id: string | null
          percepciones: number | null
          proveedor_id: string
          punto_venta: number | null
          tipo: string
          total: number
        }
        ComputedFields: never
        Insert: {
          cae?: string | null
          created_at?: string
          created_by?: string | null
          fecha: string
          fecha_vencimiento?: string | null
          id?: string
          iva?: number | null
          neto?: number | null
          numero?: number | null
          observaciones?: string | null
          org_id: string
          otros?: number | null
          pago_id?: string | null
          percepciones?: number | null
          proveedor_id: string
          punto_venta?: number | null
          tipo: string
          total: number
        }
        Update: {
          cae?: string | null
          created_at?: string
          created_by?: string | null
          fecha?: string
          fecha_vencimiento?: string | null
          id?: string
          iva?: number | null
          neto?: number | null
          numero?: number | null
          observaciones?: string | null
          org_id?: string
          otros?: number | null
          pago_id?: string | null
          percepciones?: number | null
          proveedor_id?: string
          punto_venta?: number | null
          tipo?: string
          total?: number
        }
        Relationships: []
      }
      auditoria: {
        Row: {
          anterior: Json | null
          cambios: Json | null
          created_at: string
          id: number
          operacion: string
          org_id: string
          posterior: Json | null
          registro_id: string | null
          tabla: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          anterior?: Json | null
          cambios?: Json | null
          created_at?: string
          id?: never
          operacion: string
          org_id: string
          posterior?: Json | null
          registro_id?: string | null
          tabla: string
          user_id?: string | null
        }
        Update: {
          anterior?: Json | null
          cambios?: Json | null
          created_at?: string
          id?: never
          operacion?: string
          org_id?: string
          posterior?: Json | null
          registro_id?: string | null
          tabla?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "auditoria_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      campos_fijos_config: {
        Row: {
          clave: string
          entidad: string
          etiqueta: string | null
          id: string
          oculto: boolean
          org_id: string
        }
        ComputedFields: never
        Insert: {
          clave: string
          entidad?: string
          etiqueta?: string | null
          id?: string
          oculto?: boolean
          org_id: string
        }
        Update: {
          clave?: string
          entidad?: string
          etiqueta?: string | null
          id?: string
          oculto?: boolean
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campos_fijos_config_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      campos_personalizados: {
        Row: {
          activo: boolean
          clave: string
          created_at: string
          entidad: string
          etiqueta: string
          grupo: string
          id: string
          obligatorio: boolean
          opciones: NonNullable<Json>
          orden: number
          org_id: string
          tipo_dato: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          clave: string
          created_at?: string
          entidad?: string
          etiqueta: string
          grupo?: string
          id?: string
          obligatorio?: boolean
          opciones?: NonNullable<Json>
          orden?: number
          org_id: string
          tipo_dato?: string
        }
        Update: {
          activo?: boolean
          clave?: string
          created_at?: string
          entidad?: string
          etiqueta?: string
          grupo?: string
          id?: string
          obligatorio?: boolean
          opciones?: NonNullable<Json>
          orden?: number
          org_id?: string
          tipo_dato?: string
        }
        Relationships: [
          {
            foreignKeyName: "campos_personalizados_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      impuestos_pedido: {
        Row: {
          alicuota: number | null
          base: number | null
          descripcion: string | null
          id: string
          incluido_en_precio: boolean
          monto: number
          org_id: string
          pedido_id: string
          recuperable: boolean
          tipo: string
        }
        ComputedFields: never
        Insert: {
          alicuota?: number | null
          base?: number | null
          descripcion?: string | null
          id?: string
          incluido_en_precio?: boolean
          monto: number
          org_id: string
          pedido_id: string
          recuperable?: boolean
          tipo: string
        }
        Update: {
          alicuota?: number | null
          base?: number | null
          descripcion?: string | null
          id?: string
          incluido_en_precio?: boolean
          monto?: number
          org_id?: string
          pedido_id?: string
          recuperable?: boolean
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "impuestos_pedido_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "impuestos_pedido_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos_compra"
            referencedColumns: ["id"]
          },
        ]
      }
      mcp_audit: {
        Row: {
          args_summary: NonNullable<Json>
          at: string
          connection_id: string
          duration_ms: number
          id: number
          ip: string | null
          org_id: string
          result: string
          row_count: number
          tool: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          args_summary?: NonNullable<Json>
          at?: string
          connection_id: string
          duration_ms?: number
          id?: never
          ip?: string | null
          org_id: string
          result: string
          row_count?: number
          tool: string
          user_id: string
        }
        Update: {
          args_summary?: NonNullable<Json>
          at?: string
          connection_id?: string
          duration_ms?: number
          id?: never
          ip?: string | null
          org_id?: string
          result?: string
          row_count?: number
          tool?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mcp_audit_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "mcp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mcp_audit_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      mcp_connections: {
        Row: {
          auth_ip: string | null
          auth_user_agent: string | null
          authorized_at: string | null
          client_name: string | null
          consent_version: string | null
          created_at: string
          end_reason: string | null
          ended_at: string | null
          ended_by: string | null
          expires_at: string | null
          id: string
          kind: string
          label: string
          last_client: string | null
          last_used_at: string | null
          last_used_ip: string | null
          org_id: string
          pending_expires_at: string | null
          request_count: number
          status: string
          token_hash: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth_ip?: string | null
          auth_user_agent?: string | null
          authorized_at?: string | null
          client_name?: string | null
          consent_version?: string | null
          created_at?: string
          end_reason?: string | null
          ended_at?: string | null
          ended_by?: string | null
          expires_at?: string | null
          id?: string
          kind: string
          label: string
          last_client?: string | null
          last_used_at?: string | null
          last_used_ip?: string | null
          org_id: string
          pending_expires_at?: string | null
          request_count?: number
          status?: string
          token_hash: string
          user_id: string
        }
        Update: {
          auth_ip?: string | null
          auth_user_agent?: string | null
          authorized_at?: string | null
          client_name?: string | null
          consent_version?: string | null
          created_at?: string
          end_reason?: string | null
          ended_at?: string | null
          ended_by?: string | null
          expires_at?: string | null
          id?: string
          kind?: string
          label?: string
          last_client?: string | null
          last_used_at?: string | null
          last_used_ip?: string | null
          org_id?: string
          pending_expires_at?: string | null
          request_count?: number
          status?: string
          token_hash?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mcp_connections_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          created_at: string
          org_id: string
          rol: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          org_id: string
          rol?: string
          user_id: string
        }
        Update: {
          created_at?: string
          org_id?: string
          rol?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      movimientos_stock: {
        Row: {
          cantidad: number
          costo_unitario: number | null
          created_by: string | null
          fecha: string
          id: string
          nota: string | null
          orden_produccion_id: string | null
          org_id: string
          pedido_item_id: string | null
          producto_id: string
          tipo: string
          venta_item_id: string | null
        }
        ComputedFields: never
        Insert: {
          cantidad: number
          costo_unitario?: number | null
          created_by?: string | null
          fecha?: string
          id?: string
          nota?: string | null
          orden_produccion_id?: string | null
          org_id: string
          pedido_item_id?: string | null
          producto_id: string
          tipo: string
        }
        Update: {
          cantidad?: number
          costo_unitario?: number | null
          created_by?: string | null
          fecha?: string
          id?: string
          nota?: string | null
          orden_produccion_id?: string | null
          org_id?: string
          pedido_item_id?: string | null
          producto_id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "movimientos_stock_venta_item_id_fkey"
            columns: ["venta_item_id"]
            isOneToOne: false
            referencedRelation: "venta_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimientos_stock_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimientos_stock_pedido_item_id_fkey"
            columns: ["pedido_item_id"]
            isOneToOne: false
            referencedRelation: "pedido_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimientos_stock_pedido_item_id_fkey"
            columns: ["pedido_item_id"]
            isOneToOne: false
            referencedRelation: "v_pedido_items_costo_real"
            referencedColumns: ["item_id"]
          },
          {
            foreignKeyName: "movimientos_stock_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimientos_stock_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "v_stock_actual"
            referencedColumns: ["producto_id"]
          },
        ]
      }
      ordenes_produccion: {
        Row: {
          cantidad: number
          costo_total: number | null
          costo_unitario: number | null
          created_at: string
          estado: string
          fecha: string
          id: string
          org_id: string
          receta_id: string
        }
        ComputedFields: never
        Insert: {
          cantidad: number
          costo_total?: number | null
          costo_unitario?: number | null
          created_at?: string
          estado?: string
          fecha?: string
          id?: string
          org_id: string
          receta_id: string
        }
        Update: {
          cantidad?: number
          costo_total?: number | null
          costo_unitario?: number | null
          created_at?: string
          estado?: string
          fecha?: string
          id?: string
          org_id?: string
          receta_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ordenes_produccion_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordenes_produccion_receta_id_fkey"
            columns: ["receta_id"]
            isOneToOne: false
            referencedRelation: "recetas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordenes_produccion_receta_id_fkey"
            columns: ["receta_id"]
            isOneToOne: false
            referencedRelation: "v_costo_receta"
            referencedColumns: ["receta_id"]
          },
        ]
      }
      org_counters: {
        Row: {
          clave: string
          org_id: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          clave: string
          org_id: string
          valor?: number
        }
        Update: {
          clave?: string
          org_id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "org_counters_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          prefijo_codigo: string
          condicion_iva: string | null
          created_at: string
          cuit: string | null
          domicilio: string | null
          id: string
          mcp_activado_at: string | null
          mcp_activado_por: string | null
          mcp_activo: boolean
          mcp_aviso_version: string | null
          nombre: string
          razon_social: string | null
          telefono: string | null
        }
        ComputedFields: never
        Insert: {
          prefijo_codigo?: string
          condicion_iva?: string | null
          created_at?: string
          cuit?: string | null
          domicilio?: string | null
          id?: string
          mcp_activado_at?: string | null
          mcp_activado_por?: string | null
          mcp_activo?: boolean
          mcp_aviso_version?: string | null
          nombre: string
          razon_social?: string | null
          telefono?: string | null
        }
        Update: {
          prefijo_codigo?: string
          condicion_iva?: string | null
          created_at?: string
          cuit?: string | null
          domicilio?: string | null
          id?: string
          mcp_activado_at?: string | null
          mcp_activado_por?: string | null
          mcp_activo?: boolean
          mcp_aviso_version?: string | null
          nombre?: string
          razon_social?: string | null
          telefono?: string | null
        }
        Relationships: []
      }
      ventas: {
        Row: {
          anulada_at: string | null
          cliente: string | null
          created_at: string
          created_by: string | null
          fecha: string
          id: string
          numero: number
          org_id: string
          total: number
        }
        Insert: {
          anulada_at?: string | null
          cliente?: string | null
          created_at?: string
          created_by?: string | null
          fecha?: string
          id?: string
          numero?: number
          org_id?: string
          total?: number
        }
        Update: {
          anulada_at?: string | null
          cliente?: string | null
          created_at?: string
          created_by?: string | null
          fecha?: string
          id?: string
          numero?: number
          org_id?: string
          total?: number
        }
        Relationships: [
        ]
      }
      venta_items: {
        Row: {
          cantidad: number
          id: string
          org_id: string
          precio_unitario: number
          producto_id: string
          venta_id: string
        }
        Insert: {
          cantidad?: number
          id?: string
          org_id?: string
          precio_unitario?: number
          producto_id?: string
          venta_id?: string
        }
        Update: {
          cantidad?: number
          id?: string
          org_id?: string
          precio_unitario?: number
          producto_id?: string
          venta_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venta_items_venta_id_fkey"
            columns: ["venta_id"]
            isOneToOne: false
            referencedRelation: "ventas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venta_items_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
        ]
      }
      reclamo_salidas: {
        Row: {
          cantidad: number
          control_id: string
          created_at: string
          created_by: string | null
          fecha: string
          id: string
          monto: number
          nota: string | null
          org_id: string
          pedido_id: string | null
          producto_id: string | null
          tipo: string
        }
        Insert: {
          cantidad: number
          control_id: string
          created_at?: string
          created_by?: string | null
          fecha: string
          id?: string
          monto?: number
          nota?: string | null
          org_id: string
          pedido_id: string | null
          producto_id: string | null
          tipo: string
        }
        Update: {
          cantidad?: number
          control_id?: string
          created_at?: string
          created_by?: string | null
          fecha?: string
          id?: string
          monto?: number
          nota?: string | null
          org_id?: string
          pedido_id?: string | null
          producto_id?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "reclamo_salidas_control_id_fkey"
            columns: ["control_id"]
            isOneToOne: false
            referencedRelation: "controles_calidad"
            referencedColumns: ["id"]
          },
        ]
      }
      reclamo_notas: {
        Row: {
          control_id: string
          created_at: string
          id: string
          org_id: string
          texto: string
          usuario: string | null
          usuario_nombre: string | null
        }
        Insert: {
          control_id: string
          created_at?: string
          id?: string
          org_id: string
          texto: string
          usuario?: string | null
          usuario_nombre?: string | null
        }
        Update: {
          control_id?: string
          created_at?: string
          id?: string
          org_id?: string
          texto?: string
          usuario?: string | null
          usuario_nombre?: string | null
        }
        Relationships: []
      }
      factura_cierres: {
        Row: {
          comprado: number
          created_at: string
          created_by: string | null
          facturado: number
          id: string
          nota: string
          org_id: string
          pedido_id: string
        }
        Insert: {
          comprado: number
          created_at?: string
          created_by?: string | null
          facturado: number
          id?: string
          nota: string
          org_id: string
          pedido_id: string
        }
        Update: {
          comprado?: number
          created_at?: string
          created_by?: string | null
          facturado?: number
          id?: string
          nota?: string
          org_id?: string
          pedido_id?: string
        }
        Relationships: []
      }
      factura_pedido: {
        Row: { comprobante_id: string; created_at: string; created_by: string | null; org_id: string; pedido_id: string }
        Insert: { comprobante_id: string; created_at?: string; created_by?: string | null; org_id: string; pedido_id: string }
        Update: { comprobante_id?: string; created_at?: string; created_by?: string | null; org_id?: string; pedido_id?: string }
        Relationships: []
      }
      nota_cubre: {
        Row: { org_id: string; nota_id: string; tipo: string; origen_id: string }
        Insert: { org_id: string; nota_id: string; tipo: string; origen_id: string }
        Update: { org_id?: string; nota_id?: string; tipo?: string; origen_id?: string }
        Relationships: []
      }
      controles_calidad: {
        Row: {
          aprobadas: number | null
          cantidad: number
          controlado_at: string | null
          created_at: string
          descripcion: string
          destino: string | null
          en_fallado: number
          repuestas: number
          reposicion_fecha: string | null
          reposicion_por_revisar: number
          envio_devolucion: number
          reintegro_fecha: string | null
          reintegro_medio: string | null
          reintegro_monto: number | null
          fecha_nota: string | null
          fecha_stock: string | null
          id: string
          motivo: string | null
          org_id: string
          pedido_id: string
          pedido_item_id: string
          rechazadas: number
          reclamo: string | null
          reclamo_nota: string | null
          resuelto_at: string | null
        }
        Insert: {
          aprobadas?: number | null
          cantidad?: number
          controlado_at?: string | null
          created_at?: string
          descripcion?: string
          destino?: string | null
          en_fallado?: number
          repuestas?: number
          reposicion_fecha?: string | null
          reposicion_por_revisar?: number
          envio_devolucion?: number
          reintegro_fecha?: string | null
          reintegro_medio?: string | null
          reintegro_monto?: number | null
          fecha_nota?: string | null
          fecha_stock?: string | null
          id?: string
          motivo?: string | null
          org_id?: string
          pedido_id?: string
          pedido_item_id?: string
          rechazadas?: number
          reclamo?: string | null
          reclamo_nota?: string | null
          resuelto_at?: string | null
        }
        Update: {
          aprobadas?: number | null
          cantidad?: number
          controlado_at?: string | null
          created_at?: string
          descripcion?: string
          destino?: string | null
          en_fallado?: number
          repuestas?: number
          reposicion_fecha?: string | null
          reposicion_por_revisar?: number
          envio_devolucion?: number
          reintegro_fecha?: string | null
          reintegro_medio?: string | null
          reintegro_monto?: number | null
          fecha_nota?: string | null
          fecha_stock?: string | null
          id?: string
          motivo?: string | null
          org_id?: string
          pedido_id?: string
          pedido_item_id?: string
          rechazadas?: number
          reclamo?: string | null
          reclamo_nota?: string | null
          resuelto_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "controles_calidad_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos_compra"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "controles_calidad_pedido_item_id_fkey"
            columns: ["pedido_item_id"]
            isOneToOne: true
            referencedRelation: "pedido_items"
            referencedColumns: ["id"]
          },
        ]
      }
      pagos: {
        Row: {
          cotizacion: number | null
          comprobante: string | null
          created_at: string
          estado: string
          fecha_pago: string | null
          fecha_vencimiento: string
          id: string
          medio: string | null
          monto: number
          favor_origen: string | null
          favor_tipo: string | null
          nota_credito_id: string | null
          observaciones: string | null
          org_id: string
          pedido_id: string | null
          proveedor_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cotizacion?: number | null
          comprobante?: string | null
          created_at?: string
          estado?: string
          fecha_pago?: string | null
          fecha_vencimiento: string
          id?: string
          medio?: string | null
          monto: number
          favor_origen?: string | null
          favor_tipo?: string | null
          nota_credito_id?: string | null
          observaciones?: string | null
          org_id: string
          pedido_id?: string | null
          proveedor_id: string
          updated_at?: string
        }
        Update: {
          cotizacion?: number | null
          comprobante?: string | null
          created_at?: string
          estado?: string
          fecha_pago?: string | null
          fecha_vencimiento?: string
          id?: string
          medio?: string | null
          monto?: number
          favor_origen?: string | null
          favor_tipo?: string | null
          nota_credito_id?: string | null
          observaciones?: string | null
          org_id?: string
          pedido_id?: string | null
          proveedor_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pagos_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos_compra"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_proveedor_id_fkey"
            columns: ["proveedor_id"]
            isOneToOne: false
            referencedRelation: "proveedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_proveedor_id_fkey"
            columns: ["proveedor_id"]
            isOneToOne: false
            referencedRelation: "v_deuda_proveedores"
            referencedColumns: ["proveedor_id"]
          },
        ]
      }
      pedido_items: {
        Row: {
          precio_usd: number | null
          cantidad_recibida: number | null
          cantidad: number
          codigo_proveedor: string | null
          color: string | null
          costo_neto_unitario: number | null
          descripcion: string
          id: string
          iva_alicuota: number
          iva_recuperable: boolean
          org_id: string
          pedido_id: string
          precio_unitario: number
          producto_id: string | null
          subtotal: number | null
        }
        ComputedFields: never
        Insert: {
          precio_usd?: number | null
          cantidad_recibida?: number | null
          cantidad: number
          codigo_proveedor?: string | null
          color?: string | null
          costo_neto_unitario?: never
          descripcion: string
          id?: string
          iva_alicuota?: number
          iva_recuperable?: boolean
          org_id: string
          pedido_id: string
          precio_unitario: number
          producto_id?: string | null
          subtotal?: never
        }
        Update: {
          precio_usd?: number | null
          cantidad_recibida?: number | null
          cantidad?: number
          codigo_proveedor?: string | null
          color?: string | null
          costo_neto_unitario?: never
          descripcion?: string
          id?: string
          iva_alicuota?: number
          iva_recuperable?: boolean
          org_id?: string
          pedido_id?: string
          precio_unitario?: number
          producto_id?: string | null
          subtotal?: never
        }
        Relationships: [
          {
            foreignKeyName: "pedido_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedido_items_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos_compra"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedido_items_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedido_items_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "v_stock_actual"
            referencedColumns: ["producto_id"]
          },
        ]
      }
      pedidos_compra: {
        Row: {
          moneda: string
          cotizacion: number | null
          proveedor_cuit: string | null
          proveedor_nombre: string | null
          total_pedido: number | null
          condicion_iva: string | null
          correccion_proveedor: string | null
          created_at: string
          created_by: string | null
          envio_proveedor: number
          estado: string
          fecha: string
          correccion: string | null
          correcciones: number
          fecha_despacho: string | null
          despacho_doc_id: string | null
          despacho_comprobante: Json | null
          fecha_recepcion: string | null
          fecha_comprometida?: string | null
          plazo_comprometido?: number | null
          id: string
          impuestos_adicionales: number
          motivo_saldo: string | null
          numero: number
          observaciones: string | null
          org_id: string
          otros_cargos: number
          proveedor_id: string
          subtotal_mercaderia: number
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          moneda?: string
          cotizacion?: number | null
          proveedor_cuit?: string | null
          proveedor_nombre?: string | null
          total_pedido?: number | null
          condicion_iva?: string | null
          correccion_proveedor?: string | null
          created_at?: string
          created_by?: string | null
          envio_proveedor?: number
          estado?: string
          fecha?: string
          correccion?: string | null
          correcciones?: number
          fecha_despacho?: string | null
          despacho_doc_id?: string | null
          despacho_comprobante?: Json | null
          fecha_recepcion?: string | null
          id?: string
          impuestos_adicionales?: number
          motivo_saldo?: string | null
          numero?: number
          observaciones?: string | null
          org_id: string
          otros_cargos?: number
          proveedor_id: string
          subtotal_mercaderia?: number
          total?: number
          updated_at?: string
        }
        Update: {
          moneda?: string
          cotizacion?: number | null
          proveedor_cuit?: string | null
          proveedor_nombre?: string | null
          total_pedido?: number | null
          condicion_iva?: string | null
          correccion_proveedor?: string | null
          created_at?: string
          created_by?: string | null
          envio_proveedor?: number
          estado?: string
          fecha?: string
          correccion?: string | null
          correcciones?: number
          fecha_despacho?: string | null
          despacho_doc_id?: string | null
          despacho_comprobante?: Json | null
          fecha_recepcion?: string | null
          id?: string
          impuestos_adicionales?: number
          motivo_saldo?: string | null
          numero?: number
          observaciones?: string | null
          org_id?: string
          otros_cargos?: number
          proveedor_id?: string
          subtotal_mercaderia?: number
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pedidos_compra_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedidos_compra_proveedor_id_fkey"
            columns: ["proveedor_id"]
            isOneToOne: false
            referencedRelation: "proveedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedidos_compra_proveedor_id_fkey"
            columns: ["proveedor_id"]
            isOneToOne: false
            referencedRelation: "v_deuda_proveedores"
            referencedColumns: ["proveedor_id"]
          },
        ]
      }
      productos: {
        Row: {
          activo: boolean
          campos_extra: NonNullable<Json>
          color: string | null
          costo_actual: number
          created_at: string
          id: string
          liquidacion: boolean
          nombre: string
          org_id: string
          precio_venta: number | null
          sku: string
          stock_minimo: number
          tipo: string
          unidad: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          campos_extra?: NonNullable<Json>
          color?: string | null
          costo_actual?: number
          created_at?: string
          id?: string
          liquidacion?: boolean
          nombre: string
          org_id: string
          precio_venta?: number | null
          sku?: string  // lo asigna la base
          stock_minimo?: number
          tipo?: string
          unidad?: string
          updated_at?: string
        }
        Update: {
          activo?: boolean
          campos_extra?: NonNullable<Json>
          color?: string | null
          costo_actual?: number
          created_at?: string
          id?: string
          liquidacion?: boolean
          nombre?: string
          org_id?: string
          precio_venta?: number | null
          sku?: string
          stock_minimo?: number
          tipo?: string
          unidad?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "productos_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          id: string
          nombre_completo: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          nombre_completo?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          nombre_completo?: string | null
        }
        Relationships: []
      }
      proveedor_documentos: {
        Row: {
          comprobante_id: string | null
          controlado: boolean
          created_at: string
          created_by: string | null
          fecha_documento: string
          id: string
          mime: string | null
          nombre: string
          org_id: string
          proveedor_id: string
          storage_path: string
          tamano: number
          tipo: string
        }
        ComputedFields: never
        Insert: {
          comprobante_id?: string | null
          controlado?: boolean
          created_at?: string
          created_by?: string | null
          fecha_documento?: string
          id?: string
          mime?: string | null
          nombre: string
          org_id: string
          proveedor_id: string
          storage_path: string
          tamano?: number
          tipo?: string
        }
        Update: {
          comprobante_id?: string | null
          controlado?: boolean
          created_at?: string
          created_by?: string | null
          fecha_documento?: string
          id?: string
          mime?: string | null
          nombre?: string
          org_id?: string
          proveedor_id?: string
          storage_path?: string
          tamano?: number
          tipo?: string
        }
        Relationships: []
      }
      proveedor_precios_historial: {
        Row: {
          created_at: string
          id: string
          org_id: string
          precio_anterior: number
          precio_id: string
          precio_nuevo: number
          producto: string
          proveedor_id: string
          usuario: string | null
          usuario_nombre: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          org_id: string
          precio_anterior: number
          precio_id: string
          precio_nuevo: number
          producto: string
          proveedor_id: string
          usuario?: string | null
          usuario_nombre?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          org_id?: string
          precio_anterior?: number
          precio_id?: string
          precio_nuevo?: number
          producto?: string
          proveedor_id?: string
          usuario?: string | null
          usuario_nombre?: string | null
        }
        Relationships: []
      }
      proveedor_precios: {
        Row: {
          incluye_iva: boolean | null
          iva_alicuota: number | null
          codigo: string | null
          colores: string[]
          created_at: string
          id: string
          org_id: string
          origen: string | null
          precio_venta_sugerido: number | null
          precio: number
          producto: string
          proveedor_id: string
          unidad: string | null
        }
        ComputedFields: never
        Insert: {
          incluye_iva?: boolean | null
          iva_alicuota?: number | null
          codigo?: string | null
          colores?: string[]
          created_at?: string
          id?: string
          org_id: string
          origen?: string | null
          precio_venta_sugerido?: number | null
          precio: number
          producto: string
          proveedor_id: string
          unidad?: string | null
        }
        Update: {
          incluye_iva?: boolean | null
          iva_alicuota?: number | null
          codigo?: string | null
          colores?: string[]
          created_at?: string
          id?: string
          org_id?: string
          origen?: string | null
          precio_venta_sugerido?: number | null
          precio?: number
          producto?: string
          proveedor_id?: string
          unidad?: string | null
        }
        Relationships: [
          { foreignKeyName: "proveedor_precios_proveedor_id_fkey"; columns: ["proveedor_id"]; isOneToOne: false; referencedRelation: "proveedores"; referencedColumns: ["id"] },
        ]
      }
      proveedores: {
        Row: {
          descuentos: string | null
          emite: string | null
          cotiza_usd: boolean
          dolar_tipo: string
          dolar_acordado: number | null
          campos_extra: NonNullable<Json>
          ciudad: string | null
          codigo: number
          codigo_postal: string | null
          compra_minima: number | null
          condicion_iva: string | null
          condicion_pago: string | null
          condiciones_envio: string | null
          created_at: string
          cuit: string | null
          direccion: string | null
          email: string | null
          estado: string
          id: string
          medio_pago: string | null
          nombre: string
          nombre_contacto: string | null
          observaciones: string | null
          org_id: string
          pagina_web: string | null
          plazo_entrega_dias: number | null
          plazo_pago_dias: number | null
          provincia: string | null
          rubro: string | null
          telefono: string | null
          tipo: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          descuentos?: string | null
          emite?: string | null
          cotiza_usd?: boolean
          dolar_tipo?: string
          dolar_acordado?: number | null
          campos_extra?: NonNullable<Json>
          ciudad?: string | null
          codigo?: number
          codigo_postal?: string | null
          compra_minima?: number | null
          condicion_iva?: string | null
          condicion_pago?: string | null
          condiciones_envio?: string | null
          created_at?: string
          cuit?: string | null
          direccion?: string | null
          email?: string | null
          estado?: string
          id?: string
          medio_pago?: string | null
          nombre: string
          nombre_contacto?: string | null
          observaciones?: string | null
          org_id: string
          pagina_web?: string | null
          plazo_entrega_dias?: number | null
          plazo_pago_dias?: number | null
          provincia?: string | null
          rubro?: string | null
          telefono?: string | null
          tipo?: string | null
          updated_at?: string
        }
        Update: {
          descuentos?: string | null
          emite?: string | null
          cotiza_usd?: boolean
          dolar_tipo?: string
          dolar_acordado?: number | null
          campos_extra?: NonNullable<Json>
          ciudad?: string | null
          codigo?: number
          codigo_postal?: string | null
          compra_minima?: number | null
          condicion_iva?: string | null
          condicion_pago?: string | null
          condiciones_envio?: string | null
          created_at?: string
          cuit?: string | null
          direccion?: string | null
          email?: string | null
          estado?: string
          id?: string
          medio_pago?: string | null
          nombre?: string
          nombre_contacto?: string | null
          observaciones?: string | null
          org_id?: string
          pagina_web?: string | null
          plazo_entrega_dias?: number | null
          plazo_pago_dias?: number | null
          provincia?: string | null
          rubro?: string | null
          telefono?: string | null
          tipo?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "proveedores_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      receta_costos: {
        Row: {
          descripcion: string | null
          id: string
          monto_por_unidad: number
          org_id: string
          receta_id: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          descripcion?: string | null
          id?: string
          monto_por_unidad: number
          org_id: string
          receta_id: string
          tipo: string
        }
        Update: {
          descripcion?: string | null
          id?: string
          monto_por_unidad?: number
          org_id?: string
          receta_id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "receta_costos_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receta_costos_receta_id_fkey"
            columns: ["receta_id"]
            isOneToOne: false
            referencedRelation: "recetas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receta_costos_receta_id_fkey"
            columns: ["receta_id"]
            isOneToOne: false
            referencedRelation: "v_costo_receta"
            referencedColumns: ["receta_id"]
          },
        ]
      }
      receta_items: {
        Row: {
          cantidad_por_unidad: number
          id: string
          insumo_id: string
          merma_pct: number
          org_id: string
          receta_id: string
        }
        ComputedFields: never
        Insert: {
          cantidad_por_unidad: number
          id?: string
          insumo_id: string
          merma_pct?: number
          org_id: string
          receta_id: string
        }
        Update: {
          cantidad_por_unidad?: number
          id?: string
          insumo_id?: string
          merma_pct?: number
          org_id?: string
          receta_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "receta_items_insumo_id_fkey"
            columns: ["insumo_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receta_items_insumo_id_fkey"
            columns: ["insumo_id"]
            isOneToOne: false
            referencedRelation: "v_stock_actual"
            referencedColumns: ["producto_id"]
          },
          {
            foreignKeyName: "receta_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receta_items_receta_id_fkey"
            columns: ["receta_id"]
            isOneToOne: false
            referencedRelation: "recetas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receta_items_receta_id_fkey"
            columns: ["receta_id"]
            isOneToOne: false
            referencedRelation: "v_costo_receta"
            referencedColumns: ["receta_id"]
          },
        ]
      }
      recetas: {
        Row: {
          activa: boolean
          created_at: string
          id: string
          nombre: string
          org_id: string
          producto_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          created_at?: string
          id?: string
          nombre: string
          org_id: string
          producto_id: string
          updated_at?: string
        }
        Update: {
          activa?: boolean
          created_at?: string
          id?: string
          nombre?: string
          org_id?: string
          producto_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recetas_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recetas_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recetas_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "v_stock_actual"
            referencedColumns: ["producto_id"]
          },
        ]
      }
    }
    Views: {
      v_saldos_a_favor: {
        Row: { org_id: string | null; proveedor_id: string | null; tipo: string | null; origen_id: string | null; pedido_id: string | null; numero: number | null; fecha: string | null; descripcion: string | null; total: number | null; usado: number | null; disponible: number | null }
        Relationships: []
      }
      v_faltantes: { Row: { pedido_id: string | null; monto: number | null }; Relationships: [] }
      v_costo_receta: {
        Row: {
          costo_adicional: number | null
          costo_insumos: number | null
          costo_unitario: number | null
          nombre: string | null
          org_id: string | null
          producto_id: string | null
          receta_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "recetas_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recetas_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recetas_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "v_stock_actual"
            referencedColumns: ["producto_id"]
          },
        ]
      }
      v_deuda_proveedores: {
        Row: {
          codigo: number | null
          deuda: number | null
          nombre: string | null
          org_id: string | null
          proveedor_id: string | null
          proximo_vencimiento: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "proveedores_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      v_impuestos_mensual: {
        Row: {
          mes: string | null
          monto: number | null
          org_id: string | null
          recuperable: boolean | null
          tipo: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_pagos: {
        Row: {
          cotizacion: number | null
          saldo_usd: number | null
          resto_ars: number | null
          comprobante: string | null
          created_at: string | null
          dias: number | null
          estado: string | null
          fecha_pago: string | null
          fecha_vencimiento: string | null
          id: string | null
          medio: string | null
          monto: number | null
          observaciones: string | null
          org_id: string | null
          pedido_id: string | null
          proveedor_codigo: number | null
          proveedor_id: string | null
          proveedor_nombre: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "pagos_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos_compra"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_proveedor_id_fkey"
            columns: ["proveedor_id"]
            isOneToOne: false
            referencedRelation: "proveedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_proveedor_id_fkey"
            columns: ["proveedor_id"]
            isOneToOne: false
            referencedRelation: "v_deuda_proveedores"
            referencedColumns: ["proveedor_id"]
          },
        ]
      }
      v_pedido_items_costo_real: {
        Row: {
          cantidad: number | null
          costo_neto_unitario: number | null
          costo_unitario_real: number | null
          item_id: string | null
          org_id: string | null
          pedido_id: string | null
          producto_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "pedido_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedido_items_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos_compra"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedido_items_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedido_items_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "v_stock_actual"
            referencedColumns: ["producto_id"]
          },
        ]
      }
      v_stock_actual: {
        Row: {
          bajo_minimo: boolean | null
          costo_actual: number | null
          nombre: string | null
          org_id: string | null
          producto_id: string | null
          sku: string | null
          stock: number | null
          stock_minimo: number | null
          unidad: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "productos_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      agregar_miembro: {
        Args: { p_email: string; p_org: string; p_rol: string }
        Returns: undefined
      }
      auditoria_reciente: {
        Args: { p_limite?: number; p_org: string; p_tabla?: string }
        Returns: {
          anterior: Json
          autor: string
          cambios: Json
          created_at: string
          id: number
          operacion: string
          posterior: Json
          registro_id: string
          tabla: string
        }[]
      }
      crear_organizacion: { Args: { p_nombre: string }; Returns: string }
      dashboard_resumen: { Args: { p_org: string }; Returns: Json }
      guardar_comprobante: { Args: { p_org: string; p: Json }; Returns: Json }
      eliminar_campo: { Args: { p_id: string }; Returns: undefined }
      es_admin: { Args: { p_org: string }; Returns: boolean }
      es_cuit_valido: { Args: { c: string }; Returns: boolean }
      guardar_pedido: { Args: { p_data: Json; p_id: string }; Returns: string }
      guardar_receta: { Args: { p_data: Json; p_id: string }; Returns: string }
      eliminar_pedido: {
        Args: { p_pedido: string }
        Returns: undefined
      }
      editar_reclamo: {
        Args: { p_control: string; p_motivo?: string; p_rechazadas: number }
        Returns: undefined
      }
      anular_venta: {
        Args: { p_venta: string }
        Returns: undefined
      }
      registrar_venta: {
        Args: { p_cliente: string; p_fecha: string; p_items: Json }
        Returns: number
      }
      corregir_proveedor: {
        Args: { p_pedido: string; p_proveedor: string; p_motivo: string }
        Returns: undefined
      }
      enviar_a_control: {
        Args: { p_pedido: string }
        Returns: number
      }
      controlar_reposicion: {
        Args: { p_control: string; p_aprobadas: number; p_motivo?: string; p_fecha?: string; p_nota_fecha?: string }
        Returns: undefined
      }
      aplicar_favor: { Args: { p_proveedor: string; p_pedido?: string }; Returns: number }
      vincular_nota: { Args: { p_nota: string; p_tipo: string; p_origen: string }; Returns: undefined }
      aplicar_nota_credito: {
        Args: { p_nota: string }
        Returns: number
      }
      controlar_item: {
        Args: { p_aprobadas: number; p_control: string; p_motivo?: string; p_fecha?: string; p_nota_fecha?: string }
        Returns: undefined
      }
      salida_fallado: {
        Args: { p_control: string; p_tipo: string; p_cantidad: number; p_monto?: number; p_fecha?: string; p_nota?: string }
        Returns: undefined
      }
      pasar_a_liquidacion: {
        Args: { p_control: string; p_cantidad: number; p_motivo: string; p_precio?: number }
        Returns: undefined
      }
      borrar_salida_fallado: {
        Args: { p_salida: string }
        Returns: undefined
      }
      resolver_reclamo: {
        Args: { p_control: string; p_nota?: string; p_resultado: string; p_destino?: string; p_monto?: number; p_fecha?: string; p_medio?: string; p_envio?: number; p_cantidad?: number }
        Returns: undefined
      }
      enviar_a_stock: {
        Args: { p_pedido: string }
        Returns: number
      }
      registrar_pago_pedido: {
        Args: { p_monto: number; p_motivo: string; p_pedido: string; p_cotizacion?: number }
        Returns: undefined
      }
      marcar_pago: {
        Args: { p_fecha: string; p_id: string; p_medio: string; p_cotizacion?: number }
        Returns: undefined
      }
      estado_usd: {
        Args: { p_pedido: string }
        Returns: { total_usd: number; pagado_usd: number; saldo_usd: number; resto_ars: number; pagado_mercaderia: number; cot_ref: number }
      }
      mcp_activar: { Args: { p_token: string }; Returns: Json }
      mcp_configurar: {
        Args: { p_activo: boolean; p_aviso: string }
        Returns: undefined
      }
      mcp_crear_conexion: {
        Args: {
          p_client_name: string
          p_consent: string
          p_ip: string
          p_label: string
          p_token_hash: string
          p_ua: string
        }
        Returns: string
      }
      mcp_crear_token: {
        Args: { p_consent: string; p_ip: string; p_label: string; p_ua: string }
        Returns: Json
      }
      mcp_ejecutar: {
        Args: {
          p_args?: Json
          p_client?: string
          p_ip?: string
          p_token: string
          p_tool: string
        }
        Returns: Json
      }
      mcp_herramienta: {
        Args: { p_args: Json; p_org: string; p_tool: string }
        Returns: Json
      }
      mcp_org_de: { Args: { p_user: string }; Returns: string }
      mcp_revocar: { Args: { p_id: string }; Returns: undefined }
      mcp_revocar_todas: { Args: { p_solo_mias: boolean }; Returns: number }
      miembros_de: {
        Args: { p_org: string }
        Returns: {
          email: string
          nombre: string
          rol: string
          user_id: string
        }[]
      }
      producir: {
        Args: { p_cantidad: number; p_receta: string }
        Returns: string
      }
      puede_escribir: { Args: { p_org: string }; Returns: boolean }
      puede_leer: { Args: { p_org: string }; Returns: boolean }
      recalcular_pedido: { Args: { p_pedido: string }; Returns: undefined }
      volver_pedido: {
        Args: { p_pedido: string; p_motivo: string }
        Returns: undefined
      }
      recibir_pedido: { Args: { p_pedido: string; p_recibido?: Json }; Returns: undefined }
      reordenar_campos: { Args: { p_ids: string[] }; Returns: undefined }
      sembrar_campos_proveedor: { Args: { p_org: string }; Returns: undefined }
      siguiente_numero: {
        Args: { p_clave: string; p_org: string }
        Returns: number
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

